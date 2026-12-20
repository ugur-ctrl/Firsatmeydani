import { Clock } from '../../../common/clock';
import { shortHash } from '../../../common/hash';
import {
  AdapterResult,
  BaseAdapter,
  BookRequest,
  CallContext,
  CancelResult,
  HoldResult,
  ok,
  ProviderBooking,
  ProviderHealth,
  Refundability,
} from '../adapter.types';
import { ProviderError } from '../provider-error';
import { sleep } from '../resilience/backoff';
import { unit } from './prng';

export type MockProfile = 'fast' | 'realistic' | 'chaos';

export interface MockBehavior {
  /** Yanıt gecikmesi aralığı (ms). */
  latencyMs: [number, number];
  /** Sağlayıcının UNAVAILABLE döndürme olasılığı. */
  failureRate: number;
  /** Sağlayıcının hiç yanıt vermeme (askıda kalma) olasılığı → zaman aşımı. */
  timeoutRate: number;
  /** Sağlayıcı önbelleğinden eski (stale) fiyat dönme olasılığı. */
  staleRate: number;
  /** Reprice'ta fiyat değişimi olasılığı. */
  repriceChangeRate: number;
  /** Reprice'ta stok tükenmesi olasılığı. */
  repriceSoldOutRate: number;
  /** book() sonucu (Aşama 4 senaryoları için). PENDING, `pendingConfirmMs` sonra CONFIRMED olur. */
  bookOutcome: 'CONFIRMED' | 'PENDING' | 'FAILED';
  pendingConfirmMs: number;
  /** Testlerde deterministik zorlama. */
  forced: {
    error?: 'UNAVAILABLE' | 'INVALID_RESPONSE';
    hang?: boolean;
    reprice?: 'SAME' | 'INCREASE' | 'DECREASE' | 'SOLD_OUT';
  };
}

export const MOCK_PROFILES: Record<MockProfile, MockBehavior> = {
  fast: {
    latencyMs: [0, 0],
    failureRate: 0,
    timeoutRate: 0,
    staleRate: 0,
    repriceChangeRate: 0,
    repriceSoldOutRate: 0,
    bookOutcome: 'CONFIRMED',
    pendingConfirmMs: 0,
    forced: {},
  },
  realistic: {
    latencyMs: [120, 700],
    failureRate: 0.02,
    timeoutRate: 0.01,
    staleRate: 0.06,
    repriceChangeRate: 0.15,
    repriceSoldOutRate: 0.04,
    bookOutcome: 'CONFIRMED',
    pendingConfirmMs: 5000,
    forced: {},
  },
  chaos: {
    latencyMs: [300, 2500],
    failureRate: 0.2,
    timeoutRate: 0.1,
    staleRate: 0.25,
    repriceChangeRate: 0.4,
    repriceSoldOutRate: 0.15,
    bookOutcome: 'PENDING',
    pendingConfirmMs: 10000,
    forced: {},
  },
};

interface StoredBooking extends ProviderBooking {
  providerOfferRef: string;
  refundableIfCancelled: number;
}

/**
 * Mock adapter tabanı: gecikme/hata/zaman aşımı simülasyonu ve bellek içi hold/rezervasyon deposu.
 * Rezervasyon referansları "MOCK-" önekiyle üretilir; gerçek PNR/voucher değildir.
 */
export abstract class MockAdapterBase extends BaseAdapter {
  readonly isMock = true;
  protected behavior: MockBehavior;
  private calls = 0;
  private readonly holds = new Map<string, { ref: string; expiresAt: Date }>();
  private readonly bookings = new Map<string, StoredBooking>();
  private readonly idempotency = new Map<string, string>();

  protected constructor(
    protected readonly clock: Clock,
    protected readonly seed: string,
    behavior: Partial<MockBehavior>,
  ) {
    super();
    this.behavior = { ...MOCK_PROFILES.fast, ...behavior, forced: { ...behavior.forced } };
  }

  /** Davranışı çalışma anında değiştir (testler). */
  setBehavior(patch: Partial<MockBehavior>): void {
    this.behavior = {
      ...this.behavior,
      ...patch,
      forced: { ...this.behavior.forced, ...patch.forced },
    };
  }

  protected async simulate(op: string, ctx?: CallContext): Promise<void> {
    const n = this.calls++;
    const b = this.behavior;
    const r = (salt: string): number => unit(this.seed, this.id, op, n, salt);
    if (b.forced.hang || r('timeout') < b.timeoutRate) {
      await this.wait(10 * 60_000, ctx);
    }
    const [lo, hi] = b.latencyMs;
    const ms = lo + Math.floor(r('latency') * (hi - lo + 1));
    if (ms > 0) await this.wait(ms, ctx);
    if (b.forced.error) throw new ProviderError(this.id, b.forced.error, 'mock: zorlanmış hata');
    if (r('fail') < b.failureRate) {
      throw new ProviderError(this.id, 'UNAVAILABLE', 'mock: sağlayıcı geçici olarak erişilemez');
    }
  }

  private async wait(ms: number, ctx?: CallContext): Promise<void> {
    try {
      await sleep(ms, ctx?.signal);
    } catch {
      throw new ProviderError(this.id, 'ABORTED', 'çağrı iptal edildi');
    }
  }

  override async health(ctx?: CallContext): Promise<AdapterResult<ProviderHealth>> {
    const started = Date.now();
    await this.simulate('health', ctx);
    return ok({ status: 'up', latencyMs: Date.now() - started });
  }

  // ---- Bellek içi hold / book / cancel (yalnız desteklenen yetenekler için çağrılır) ----

  /** Alt sınıf: referansın güncel fiyatı + iptalde iade edilebilir tutar; satılamıyorsa null. */
  protected abstract quoteForBooking(
    ref: string,
  ): { totalMinor: number; currency: string; refundableMinor: number; paxCount: number } | null;

  protected async doHold(ref: string, ctx?: CallContext): Promise<AdapterResult<HoldResult>> {
    await this.simulate('hold', ctx);
    if (!this.quoteForBooking(ref)) throw new ProviderError(this.id, 'NOT_FOUND', 'teklif yok');
    const expiresAt = new Date(this.clock.now().getTime() + 20 * 60_000);
    const holdId = this.holdIdFor(ref, expiresAt);
    this.holds.set(holdId, { ref, expiresAt });
    return ok({ holdId, expiresAt });
  }

  /**
   * Hold kimliği kendini doğrular (süre + teklif özeti): API süreci hold alıp ayrı işçi süreci book
   * çağırdığında da (farklı bellek) mock doğrulama çalışır. Gerçek sağlayıcıda hold sağlayıcıda tutulur.
   */
  private holdIdFor(ref: string, expiresAt: Date): string {
    const exp = expiresAt.getTime().toString(36).toUpperCase();
    return `MOCK-HOLD-${exp}-${shortHash(`${this.id}|${ref}|${exp}`, 10).toUpperCase()}`;
  }

  private resolveHold(holdId: string, ref: string): { ref: string; expiresAt: Date } | null {
    const known = this.holds.get(holdId);
    if (known) return known;
    const m = /^MOCK-HOLD-([0-9A-Z]+)-[0-9A-Z]+$/.exec(holdId);
    if (!m) return null;
    const expiresAt = new Date(parseInt(m[1], 36));
    return this.holdIdFor(ref, expiresAt) === holdId ? { ref, expiresAt } : null;
  }

  protected async doBook(
    req: BookRequest,
    ctx?: CallContext,
  ): Promise<AdapterResult<ProviderBooking>> {
    const existing = this.idempotency.get(req.idempotencyKey);
    if (existing) return ok(this.publicBooking(this.bookings.get(existing)!));
    await this.simulate('book', ctx);
    if (req.holdId) {
      const hold = this.resolveHold(req.holdId, req.providerOfferRef);
      if (!hold || hold.ref !== req.providerOfferRef || hold.expiresAt <= this.clock.now()) {
        throw new ProviderError(this.id, 'BAD_REQUEST', 'hold geçersiz veya süresi dolmuş');
      }
    }
    const quote = this.quoteForBooking(req.providerOfferRef);
    const now = this.clock.now();
    const reference = `MOCK-${shortHash(`${this.id}|${req.idempotencyKey}`, 6).toUpperCase()}`;
    let status: ProviderBooking['status'] = this.behavior.bookOutcome;
    if (!quote) status = 'FAILED';
    else if (req.travellers.length !== quote.paxCount) {
      throw new ProviderError(this.id, 'BAD_REQUEST', 'yolcu sayısı teklifle uyuşmuyor');
    }
    const stored: StoredBooking = {
      providerReference: status === 'FAILED' ? null : reference,
      status,
      totalMinor: quote?.totalMinor ?? 0,
      currency: quote?.currency ?? 'TRY',
      createdAt: now,
      providerOfferRef: req.providerOfferRef,
      refundableIfCancelled: quote?.refundableMinor ?? 0,
    };
    this.bookings.set(reference, stored);
    this.idempotency.set(req.idempotencyKey, reference);
    if (req.holdId) this.holds.delete(req.holdId);
    return ok(this.publicBooking(stored));
  }

  protected async doGetBooking(
    reference: string,
    ctx?: CallContext,
  ): Promise<AdapterResult<ProviderBooking>> {
    await this.simulate('getBooking', ctx);
    const b = this.bookings.get(reference);
    if (!b) throw new ProviderError(this.id, 'NOT_FOUND', 'rezervasyon yok');
    if (
      b.status === 'PENDING' &&
      this.clock.now().getTime() - b.createdAt.getTime() >= this.behavior.pendingConfirmMs
    ) {
      b.status = 'CONFIRMED';
    }
    return ok(this.publicBooking(b));
  }

  protected async doCancel(
    reference: string,
    idempotencyKey: string,
    ctx?: CallContext,
  ): Promise<AdapterResult<CancelResult>> {
    const b = this.bookings.get(reference);
    if (!b) throw new ProviderError(this.id, 'NOT_FOUND', 'rezervasyon yok');
    if (b.status === 'CANCELLED') {
      return ok({
        status: 'CANCELLED',
        refundableMinor: b.refundableIfCancelled,
        currency: b.currency,
      });
    }
    await this.simulate(`cancel:${idempotencyKey}`, ctx);
    if (b.status !== 'CONFIRMED') {
      return ok({ status: 'REJECTED', refundableMinor: 0, currency: b.currency });
    }
    b.status = 'CANCELLED';
    return ok({
      status: 'CANCELLED',
      refundableMinor: b.refundableIfCancelled,
      currency: b.currency,
    });
  }

  private publicBooking(b: StoredBooking): ProviderBooking {
    return {
      providerReference: b.providerReference,
      status: b.status,
      totalMinor: b.totalMinor,
      currency: b.currency,
      createdAt: b.createdAt,
    };
  }
}

export function encodeRef(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeRef<T>(providerId: string, ref: string): T {
  try {
    return JSON.parse(Buffer.from(ref, 'base64url').toString('utf8')) as T;
  } catch {
    throw new ProviderError(providerId, 'NOT_FOUND', 'tanınmayan teklif referansı');
  }
}

export function refundableAmount(
  refundability: Refundability,
  penaltyPercent: number | null,
  baseMinor: number,
  taxesMinor: number,
  totalMinor: number,
): number {
  if (refundability === 'REFUNDABLE')
    return totalMinor - Math.round((baseMinor * (penaltyPercent ?? 0)) / 100);
  if (refundability === 'PARTIALLY_REFUNDABLE') {
    return totalMinor - Math.round((baseMinor * (penaltyPercent ?? 100)) / 100);
  }
  // İade edilemez tarifede yalnız vergiler iade edilir (mock kural).
  return taxesMinor;
}
