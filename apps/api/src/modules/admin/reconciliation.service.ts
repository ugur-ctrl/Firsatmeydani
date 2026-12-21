import { Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { newId } from '../../common/ids';
import { ENV, Env } from '../../config/env';
import { reconciliationMismatches, reconciliationRuns } from '../../observability/metrics';
import { writeAudit } from '../audit/audit';
import { TERMINAL } from '../booking/state-machine';
import { STORE, Store, txWithRetry } from '../store/store';
import type { BookingRow, PaymentRow, RefundRow } from '../store/store.types';

export type MismatchKind =
  | 'CAPTURED_ON_CLOSED_BOOKING'
  | 'AUTHORIZATION_OPEN_ON_CLOSED_BOOKING'
  | 'BOOKING_PAID_WITHOUT_CAPTURE'
  | 'AMOUNT_MISMATCH'
  | 'DUPLICATE_PAYMENT_HELD'
  | 'REFUND_FAILED'
  | 'REFUND_STUCK';

export interface Mismatch {
  kind: MismatchKind;
  severity: 'HIGH' | 'MEDIUM';
  bookingId: string;
  bookingStatus: BookingRow['status'];
  paymentId: string | null;
  refundId: string | null;
  detail: string;
}

/** Tahsilat ile uyumlu (para tutulması beklenen) rezervasyon durumları. */
const MONEY_EXPECTED = new Set([
  'BOOKING_PENDING',
  'CONFIRMED',
  'CAPTURED',
  'FULFILLED',
  'CANCELLATION_REQUESTED',
  'VOID_OR_REFUND_PENDING',
  'REQUIRES_MANUAL_REVIEW',
  'BOOKING_FAILED',
]);
const HELD = new Set(['AUTHORIZED', 'CAPTURED', 'PARTIALLY_REFUNDED']);
const REFUND_STUCK_MS = 24 * 3_600_000;
const MAX_BOOKINGS = 5_000;
/** Zamanlanmış çalışmada tek tek yazılan uyarı kaydı üst sınırı (fazlası özet kayıtta sayılır). */
export const MAX_ALERTS_PER_RUN = 200;
const RECONCILIATION_ACTOR = { type: 'SYSTEM' as const, id: 'reconciliation' };

/**
 * Mutabakat raporu: dönem içinde oluşturulan rezervasyonların ödeme kayıtları (sandbox ödeme kuruluşunun
 * webhook ve senkron yanıtlarıyla tutulan Payment/Refund satırları) ile rezervasyon durumlarının
 * karşılaştırması. Gerçek ödeme kuruluşu mutabakat dosyası (settlement) Aşama 5 sonrası PSP seçimine bağlı.
 */
@Injectable()
export class ReconciliationService {
  private readonly log = new Logger('Reconciliation');

  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /**
   * Zamanlanmış mutabakat (işçide, `RECONCILIATION_CRON`): son `RECONCILIATION_LOOKBACK_HOURS` saatte
   * oluşturulan rezervasyonlar taranır. Sonuç denetim kaydına yazılır (`RECONCILIATION_COMPLETED` özet +
   * uyuşmazlık başına `RECONCILIATION_ALERT`), metrikler commit sonrası sayılır, uyuşmazlıkta uyarı logu.
   * Uyuşmazlık düzelene kadar her çalışmada yeniden raporlanır (sürekli alarm).
   */
  async runScheduled(): Promise<{ runId: string; mismatches: number; high: number }> {
    const now = this.clock.now();
    const from = new Date(now.getTime() - this.env.RECONCILIATION_LOOKBACK_HOURS * 3_600_000);
    const rep = await this.report(from, now);
    const runId = newId('rc');
    const byKind: Record<string, number> = {};
    for (const m of rep.mismatches) byKind[m.kind] = (byKind[m.kind] ?? 0) + 1;
    const high = rep.mismatches.filter((m) => m.severity === 'HIGH').length;
    await txWithRetry(this.store, async (r) => {
      await writeAudit(
        r,
        now,
        RECONCILIATION_ACTOR,
        'RECONCILIATION_COMPLETED',
        { type: 'reconciliation', id: runId },
        {
          from: rep.from,
          to: rep.to,
          bookings: rep.totals.bookings,
          mismatches: rep.mismatches.length,
          high,
          byKind,
          truncated: rep.truncated,
          alertsWritten: Math.min(rep.mismatches.length, MAX_ALERTS_PER_RUN),
        },
      );
      for (const m of rep.mismatches.slice(0, MAX_ALERTS_PER_RUN)) {
        await writeAudit(
          r,
          now,
          RECONCILIATION_ACTOR,
          'RECONCILIATION_ALERT',
          { type: 'booking', id: m.bookingId },
          {
            runId,
            kind: m.kind,
            severity: m.severity,
            bookingStatus: m.bookingStatus,
            paymentId: m.paymentId,
            refundId: m.refundId,
          },
        );
      }
      r.afterCommit(() => {
        reconciliationRuns.add(1, { result: rep.mismatches.length ? 'mismatch' : 'clean' });
        for (const m of rep.mismatches) {
          reconciliationMismatches.add(1, { kind: m.kind, severity: m.severity });
        }
      });
    });
    if (rep.mismatches.length) {
      this.log.warn(
        `Mutabakat uyuşmazlığı: ${rep.mismatches.length} kayıt (${high} yüksek önem), çalışma ${runId}`,
      );
    } else {
      this.log.log(`Mutabakat temiz (${rep.totals.bookings} rezervasyon), çalışma ${runId}`);
    }
    return { runId, mismatches: rep.mismatches.length, high };
  }

  async report(from: Date, to: Date) {
    const now = this.clock.now();
    return this.store.tx(async (r) => {
      const bookings: BookingRow[] = [];
      let cursor: string | null = null;
      do {
        const page = await r.searchBookings({ createdFrom: from, createdTo: to }, cursor, 500);
        bookings.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor && bookings.length < MAX_BOOKINGS);
      const ids = bookings.map((b) => b.id);
      const payments = ids.length ? await r.listPaymentsByBookings(ids) : [];
      const refunds = ids.length ? await r.listRefundsByBookings(ids) : [];
      const byBooking = <T extends { bookingId: string }>(rows: T[]) => {
        const m = new Map<string, T[]>();
        for (const x of rows) m.set(x.bookingId, [...(m.get(x.bookingId) ?? []), x]);
        return m;
      };
      const pay = byBooking(payments);
      const ref = byBooking(refunds);
      const mismatches: Mismatch[] = [];
      for (const b of bookings) {
        mismatches.push(...this.check(b, pay.get(b.id) ?? [], ref.get(b.id) ?? [], now));
      }
      const captured = payments.reduce((s, p) => s + p.capturedMinor, 0);
      const refunded = payments.reduce((s, p) => s + p.refundedMinor, 0);
      const authorizedOpen = payments
        .filter((p) => p.status === 'AUTHORIZED')
        .reduce((s, p) => s + p.amountMinor, 0);
      return {
        from: from.toISOString(),
        to: to.toISOString(),
        generatedAt: now.toISOString(),
        truncated: bookings.length >= MAX_BOOKINGS,
        mock: true as const,
        totals: {
          bookings: bookings.length,
          payments: payments.length,
          refunds: refunds.length,
          captured: { amountMinor: captured, currency: 'TRY' },
          refunded: { amountMinor: refunded, currency: 'TRY' },
          net: { amountMinor: captured - refunded, currency: 'TRY' },
          authorizedOpen: { amountMinor: authorizedOpen, currency: 'TRY' },
        },
        mismatches,
      };
    });
  }

  check(b: BookingRow, payments: PaymentRow[], refunds: RefundRow[], now: Date): Mismatch[] {
    const out: Mismatch[] = [];
    const add = (
      kind: MismatchKind,
      severity: Mismatch['severity'],
      detail: string,
      ids: { paymentId?: string; refundId?: string } = {},
    ) =>
      out.push({
        kind,
        severity,
        bookingId: b.id,
        bookingStatus: b.status,
        paymentId: ids.paymentId ?? null,
        refundId: ids.refundId ?? null,
        detail,
      });
    const primary = payments.find((p) => p.primary);
    for (const p of payments) {
      const net = p.capturedMinor - p.refundedMinor;
      if (!p.primary && HELD.has(p.status) && (p.status === 'AUTHORIZED' || net > 0)) {
        add('DUPLICATE_PAYMENT_HELD', 'HIGH', 'Rezervasyona bağlanmamış ödemede para tutuluyor.', {
          paymentId: p.id,
        });
      }
    }
    if (primary) {
      const net = primary.capturedMinor - primary.refundedMinor;
      const closed = TERMINAL.has(b.status) || !MONEY_EXPECTED.has(b.status);
      if (closed && net > 0 && b.status !== 'REFUNDED' && b.status !== 'CANCELLED') {
        add(
          'CAPTURED_ON_CLOSED_BOOKING',
          'HIGH',
          `Kapanmış rezervasyonda net ${net} kuruş tahsilat.`,
          {
            paymentId: primary.id,
          },
        );
      }
      if (b.status === 'CANCELLED' && net > 0 && primary.refundedMinor === 0) {
        // İptal edildi ama hiç iade yok: iade edilemez tarife olabilir; finans gözden geçirmeli.
        add('CAPTURED_ON_CLOSED_BOOKING', 'MEDIUM', 'İptal edilen rezervasyonda iade kaydı yok.', {
          paymentId: primary.id,
        });
      }
      if (TERMINAL.has(b.status) && primary.status === 'AUTHORIZED') {
        add(
          'AUTHORIZATION_OPEN_ON_CLOSED_BOOKING',
          'HIGH',
          'Kapanmış rezervasyonda provizyon serbest bırakılmamış.',
          { paymentId: primary.id },
        );
      }
      if (primary.capturedMinor > 0 && primary.capturedMinor !== b.totalMinor) {
        add(
          'AMOUNT_MISMATCH',
          'HIGH',
          `Tahsilat ${primary.capturedMinor} ≠ rezervasyon toplamı ${b.totalMinor} (kuruş).`,
          { paymentId: primary.id },
        );
      }
    }
    if (
      ['CAPTURED', 'FULFILLED'].includes(b.status) &&
      !(primary && ['CAPTURED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(primary.status))
    ) {
      add(
        'BOOKING_PAID_WITHOUT_CAPTURE',
        'HIGH',
        'Rezervasyon tahsil edildi görünüyor, ödeme kaydında tahsilat yok.',
        primary ? { paymentId: primary.id } : {},
      );
    }
    for (const x of refunds) {
      if (x.status === 'FAILED') {
        add('REFUND_FAILED', 'HIGH', 'İade ödeme kuruluşunca reddedildi.', {
          paymentId: x.paymentId,
          refundId: x.id,
        });
      } else if (
        x.status === 'PENDING' &&
        now.getTime() - x.updatedAt.getTime() > REFUND_STUCK_MS
      ) {
        add('REFUND_STUCK', 'MEDIUM', 'İade 24 saatten uzun süredir sonuçlanmadı.', {
          paymentId: x.paymentId,
          refundId: x.id,
        });
      }
    }
    return out;
  }
}
