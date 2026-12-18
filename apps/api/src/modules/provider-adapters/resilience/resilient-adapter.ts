import { Logger } from '@nestjs/common';
import { SpanStatusCode, trace } from '@opentelemetry/api';
import {
  AdapterResult,
  BookRequest,
  CallContext,
  Capability,
  CancelResult,
  FlightSearchQuery,
  HoldResult,
  HotelSearchQuery,
  IDEMPOTENT_CAPABILITIES,
  OfferRules,
  ProviderAdapter,
  ProviderBooking,
  ProviderHealth,
  RawFlightOffer,
  RawRoomOffer,
  RepriceOutcome,
} from '../adapter.types';
import { ProviderError, toProviderError } from '../provider-error';
import { backoffDelay, sleep } from './backoff';
import { CircuitBreaker, CircuitState } from './circuit-breaker';
import { TokenBucket } from './token-bucket';

export interface ResiliencePolicy {
  /** Tek deneme zaman aşımı. */
  timeoutMs: number;
  /** İdempotent okumalarda ek deneme sayısı (0 = retry yok). */
  retries: number;
  backoffBaseMs: number;
  backoffMaxMs: number;
  rateLimit: { capacity: number; refillPerSecond: number };
  breaker: { failureThreshold: number; openMs: number };
}

export const DEFAULT_POLICY: ResiliencePolicy = {
  timeoutMs: 2500,
  retries: 1,
  backoffBaseMs: 100,
  backoffMaxMs: 800,
  rateLimit: { capacity: 20, refillPerSecond: 10 },
  breaker: { failureThreshold: 5, openMs: 30_000 },
};

export interface ResilienceDeps {
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
}

export interface ResilienceSnapshot {
  circuit: CircuitState;
  consecutiveFailures: number;
  rateLimitTokens: number;
}

const tracer = trace.getTracer('firsatmeydani.provider-adapters');

/**
 * Bir adapter'ı rate limit → devre kesici → (retry + backoff) → zaman aşımı katmanlarıyla sarar ve
 * her çağrı için OpenTelemetry span'i açar. Retry yalnız idempotent okumalarda yapılır;
 * hold/book/cancel asla otomatik tekrarlanmaz (çift rezervasyon riski). `health` devre kesiciyi
 * ve rate limit'i atlar ki açık devrede de sağlık görülebilsin.
 */
export class ResilientAdapter implements ProviderAdapter {
  private readonly bucket: TokenBucket;
  private readonly breaker: CircuitBreaker;
  private readonly log: Logger;
  private readonly sleepFn: (ms: number, signal?: AbortSignal) => Promise<void>;
  private readonly random: () => number;

  constructor(
    readonly inner: ProviderAdapter,
    readonly policy: ResiliencePolicy = DEFAULT_POLICY,
    deps: ResilienceDeps = {},
  ) {
    const now = deps.now ?? Date.now;
    this.bucket = new TokenBucket(policy.rateLimit, now);
    this.breaker = new CircuitBreaker(policy.breaker, now);
    this.sleepFn = deps.sleep ?? sleep;
    this.random = deps.random ?? Math.random;
    this.log = new Logger(`Provider:${inner.id}`);
  }

  get id(): string {
    return this.inner.id;
  }
  get name(): string {
    return this.inner.name;
  }
  get type(): ProviderAdapter['type'] {
    return this.inner.type;
  }
  get isMock(): boolean {
    return this.inner.isMock;
  }
  get capabilities(): ReadonlySet<Capability> {
    return this.inner.capabilities;
  }

  snapshot(): ResilienceSnapshot {
    return {
      circuit: this.breaker.currentState(),
      consecutiveFailures: this.breaker.consecutiveFailures(),
      rateLimitTokens: this.bucket.available(),
    };
  }

  searchFlights(q: FlightSearchQuery): Promise<AdapterResult<RawFlightOffer[]>> {
    return this.call('searchFlights', (ctx) => this.inner.searchFlights(q, ctx));
  }
  searchHotels(q: HotelSearchQuery): Promise<AdapterResult<RawRoomOffer[]>> {
    return this.call('searchHotels', (ctx) => this.inner.searchHotels(q, ctx));
  }
  reprice(ref: string): Promise<AdapterResult<RepriceOutcome>> {
    return this.call('reprice', (ctx) => this.inner.reprice(ref, ctx));
  }
  hold(ref: string): Promise<AdapterResult<HoldResult>> {
    return this.call('hold', (ctx) => this.inner.hold(ref, ctx));
  }
  book(req: BookRequest): Promise<AdapterResult<ProviderBooking>> {
    return this.call('book', (ctx) => this.inner.book(req, ctx));
  }
  getBooking(ref: string): Promise<AdapterResult<ProviderBooking>> {
    return this.call('getBooking', (ctx) => this.inner.getBooking(ref, ctx));
  }
  cancel(ref: string, key: string): Promise<AdapterResult<CancelResult>> {
    return this.call('cancel', (ctx) => this.inner.cancel(ref, key, ctx));
  }
  getRules(ref: string): Promise<AdapterResult<OfferRules>> {
    return this.call('getRules', (ctx) => this.inner.getRules(ref, ctx));
  }
  health(): Promise<AdapterResult<ProviderHealth>> {
    return this.call('health', (ctx) => this.inner.health(ctx));
  }

  private async call<T>(
    capability: Capability,
    fn: (ctx: CallContext) => Promise<AdapterResult<T>>,
  ): Promise<AdapterResult<T>> {
    return tracer.startActiveSpan(`provider.${capability}`, async (span) => {
      span.setAttributes({
        'provider.id': this.id,
        'provider.mock': this.isMock,
        'provider.capability': capability,
      });
      try {
        if (!this.capabilities.has(capability)) {
          span.setAttribute('provider.result', 'unsupported');
          return await fn({});
        }
        const guarded = capability !== 'health';
        if (guarded && !this.bucket.tryTake()) {
          throw new ProviderError(this.id, 'RATE_LIMITED', 'istemci tarafı istek sınırı aşıldı');
        }
        const maxAttempts = IDEMPOTENT_CAPABILITIES.has(capability) ? 1 + this.policy.retries : 1;
        let lastError: ProviderError | undefined;
        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          if (attempt > 0) {
            const delay = backoffDelay(
              attempt - 1,
              this.policy.backoffBaseMs,
              this.policy.backoffMaxMs,
              this.random,
            );
            span.addEvent('retry', { attempt, delayMs: delay });
            await this.sleepFn(delay);
          }
          if (guarded && !this.breaker.tryAcquire()) {
            throw new ProviderError(this.id, 'CIRCUIT_OPEN', 'devre açık, çağrı yapılmadı');
          }
          try {
            const result = await this.withTimeout(fn);
            if (guarded) this.breaker.onSuccess();
            span.setAttribute('provider.attempts', attempt + 1);
            span.setAttribute('provider.result', result.kind);
            return result;
          } catch (err) {
            const pe = toProviderError(this.id, err);
            lastError = pe;
            if (guarded) {
              if (pe.countsAsFailure) this.breaker.onFailure();
              else this.breaker.onNeutral();
            }
            if (!pe.retryable) break;
          }
        }
        throw lastError ?? new ProviderError(this.id, 'UNAVAILABLE', 'bilinmeyen hata');
      } catch (err) {
        const pe = toProviderError(this.id, err);
        span.setAttribute('provider.error_code', pe.code);
        span.setStatus({ code: SpanStatusCode.ERROR, message: pe.code });
        this.log.warn(`${capability} başarısız: ${pe.code}`);
        throw pe;
      } finally {
        span.end();
      }
    });
  }

  private withTimeout<T>(fn: (ctx: CallContext) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new ProviderError(this.id, 'TIMEOUT', `${this.policy.timeoutMs} ms aşıldı`));
      }, this.policy.timeoutMs);
    });
    return Promise.race([fn({ signal: controller.signal }), timeout]).finally(() =>
      clearTimeout(timer),
    );
  }
}
