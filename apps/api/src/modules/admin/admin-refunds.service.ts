import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { newId } from '../../common/ids';
import { ProblemException } from '../../common/problem';
import { writeAudit } from '../audit/audit';
import { bookingNotFound } from '../booking/booking.errors';
import { BookingTransitions } from '../booking/transitions';
import type { Principal } from '../identity/principal';
import { staffActions } from '../../observability/metrics';
import { STORE, Store, txWithRetry } from '../store/store';
import type { RefundRow } from '../store/store.types';
import { presentRefund } from './admin.presenter';
import type { StaffRefundInput } from './admin.schemas';
import { staffActor, staffNote } from './staff-actor';

/** İade talep edilebilen rezervasyon durumları (müşteri hizmeti / sağlayıcı iadesi). */
const REFUNDABLE_BOOKING = new Set([
  'CAPTURED',
  'FULFILLED',
  'CANCELLED',
  'REFUNDED',
  'REQUIRES_MANUAL_REVIEW',
]);

const refundNotFound = () => new ProblemException(404, 'REFUND_NOT_FOUND', 'İade kaydı bulunamadı');

/**
 * Personel iadesi (dört göz): SUPPORT/OPERATIONS/ADMIN talep eder (AWAITING_APPROVAL), FINANCE/ADMIN
 * onaylar veya reddeder. Talep eden kendi talebini onaylayamaz (kod + DB CHECK). Onaylanan iade outbox
 * üzerinden sandbox ödeme kuruluşuna gider (`payment.compensate`, iade kimliği sabit → tekrar güvenli).
 * Otomatik telafi iadeleri (başarısız rezervasyon, çift ödeme, müşteri iptali) onay beklemez.
 */
@Injectable()
export class AdminRefundsService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly transitions: BookingTransitions,
  ) {}

  async list(statuses: RefundRow['status'][] | undefined, cursor: string | null, limit: number) {
    const page = await this.store.tx((r) =>
      r.listRefundsByStatus(statuses ?? ['AWAITING_APPROVAL', 'PENDING', 'FAILED'], cursor, limit),
    );
    return { items: page.items.map(presentRefund), nextCursor: page.nextCursor };
  }

  async request(principal: Principal, bookingId: string, input: StaffRefundInput) {
    const actor = staffActor(principal);
    const note = staffNote(input.note);
    const row = await txWithRetry(this.store, async (r) => {
      const b = await r.findBooking(bookingId);
      if (!b) throw bookingNotFound();
      if (!REFUNDABLE_BOOKING.has(b.status)) {
        throw new ProblemException(
          409,
          'INVALID_BOOKING_STATE',
          'Bu rezervasyon için iade talebi açılamaz',
          `Güncel durum: ${b.status}.`,
          { bookingStatus: b.status },
        );
      }
      if (input.amount.currency !== b.currency) {
        throw new ProblemException(422, 'VALIDATION_ERROR', 'İstek doğrulanamadı', undefined, {
          errors: [{ path: 'amount.currency', message: `Para birimi ${b.currency} olmalı.` }],
        });
      }
      const primary = (await r.listPayments(b.id)).find((p) => p.primary);
      if (!primary || !['CAPTURED', 'PARTIALLY_REFUNDED'].includes(primary.status)) {
        throw new ProblemException(
          409,
          'PAYMENT_NOT_CAPTURED',
          'İade edilecek tahsilat yok',
          'Bu rezervasyonda tahsil edilmiş bir ödeme bulunmuyor.',
        );
      }
      const reserved = (await r.listRefunds(b.id))
        .filter(
          (x) => x.paymentId === primary.id && ['AWAITING_APPROVAL', 'PENDING'].includes(x.status),
        )
        .reduce((sum, x) => sum + x.amountMinor, 0);
      const available = primary.capturedMinor - primary.refundedMinor - reserved;
      if (input.amount.amountMinor > available) {
        throw new ProblemException(
          422,
          'REFUND_EXCEEDS_CAPTURED',
          'İade tutarı tahsil edilen tutarı aşıyor',
          `İade edilebilir en fazla tutar: ${available} kuruş.`,
          { available: { amountMinor: Math.max(0, available), currency: b.currency } },
        );
      }
      const now = this.clock.now();
      const refund: RefundRow = {
        id: newId('rf'),
        bookingId: b.id,
        paymentId: primary.id,
        amountMinor: input.amount.amountMinor,
        currency: b.currency,
        status: 'AWAITING_APPROVAL',
        reason: `STAFF_${input.reasonCode}`,
        pspReference: null,
        requestedBy: principal.userId,
        decidedBy: null,
        decidedAt: null,
        note,
        createdAt: now,
        updatedAt: now,
      };
      await r.insertRefund(refund);
      await writeAudit(
        r,
        now,
        actor,
        'REFUND_REQUESTED',
        { type: 'booking', id: b.id },
        {
          refundId: refund.id,
          amountMinor: refund.amountMinor,
          reasonCode: input.reasonCode,
          note,
        },
      );
      return refund;
    });
    staffActions.add(1, { action: 'refund_request' });
    return presentRefund(row);
  }

  async decide(principal: Principal, refundId: string, approve: boolean, noteRaw: string) {
    const actor = staffActor(principal);
    const note = staffNote(noteRaw);
    const row = await txWithRetry(this.store, async (r) => {
      const refund = /^rf_[0-9A-Za-z_]{6,60}$/.test(refundId) ? await r.findRefund(refundId) : null;
      if (!refund) throw refundNotFound();
      if (refund.status !== 'AWAITING_APPROVAL') {
        throw new ProblemException(
          409,
          'REFUND_NOT_AWAITING_APPROVAL',
          'İade onay beklemiyor',
          `Güncel durum: ${refund.status}.`,
        );
      }
      if (refund.requestedBy === principal.userId) {
        throw new ProblemException(
          403,
          'FOUR_EYES_REQUIRED',
          'Kendi talebinizi onaylayamazsınız',
          'İade talebini, talep edenden farklı bir yetkili onaylamalı veya reddetmeli.',
        );
      }
      const now = this.clock.now();
      const patch: Partial<RefundRow> = {
        status: approve ? 'PENDING' : 'REJECTED',
        decidedBy: principal.userId,
        decidedAt: now,
        note: `${refund.note ?? ''}\n— Karar: ${note}`.trim().slice(0, 500),
        updatedAt: now,
      };
      await r.updateRefund(refund.id, patch);
      if (approve) {
        await this.transitions.outbox(r, 'payment.compensate', refund.bookingId, {
          paymentId: refund.paymentId,
          amountMinor: refund.amountMinor,
          refundId: refund.id,
          reason: refund.reason,
        });
      }
      await writeAudit(
        r,
        now,
        actor,
        approve ? 'REFUND_APPROVED' : 'REFUND_REJECTED',
        { type: 'booking', id: refund.bookingId },
        { refundId: refund.id, amountMinor: refund.amountMinor, note },
      );
      return { ...refund, ...patch } as RefundRow;
    });
    staffActions.add(1, { action: approve ? 'refund_approve' : 'refund_reject' });
    return presentRefund(row);
  }
}
