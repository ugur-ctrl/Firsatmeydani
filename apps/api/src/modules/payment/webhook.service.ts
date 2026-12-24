import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { CLOCK, Clock } from '../../common/clock';
import { newId } from '../../common/ids';
import { ProblemException } from '../../common/problem';
import { sha256Hex } from '../../common/security/digest';
import { ENV, Env } from '../../config/env';
import { writeAudit } from '../audit/audit';
import { BookingSaga } from '../booking/saga/booking-saga';
import { BookingTransitions, PSP } from '../booking/transitions';
import { Repo, STORE, Store, txWithRetry } from '../store/store';
import type { PaymentRow } from '../store/store.types';
import { webhookEvents } from '../../observability/metrics';
import { verifyWebhookSignature } from './webhook-signature';

export const webhookEventSchema = z.object({
  eventId: z.string().min(1).max(128),
  type: z.enum([
    'payment.authorized',
    'payment.captured',
    'payment.failed',
    'payment.voided',
    'refund.succeeded',
    'refund.failed',
  ]),
  sessionId: z.string().min(1).max(64),
  bookingId: z.string().min(1).max(64),
  pspReference: z.string().max(128).optional(),
  amount: z
    .object({ amountMinor: z.number().int().min(0), currency: z.string().regex(/^[A-Z]{3}$/) })
    .optional(),
  failureCode: z.string().max(64).optional(),
  occurredAt: z.iso.datetime(),
});

export type WebhookEvent = z.infer<typeof webhookEventSchema>;

/** Müşterinin zaman çizelgesinde gördüğü ret nedeni. Bilinmeyen kodda genel durum metni kullanılır. */
const PAYMENT_FAILURE_NOTES: Record<string, string> = {
  INSUFFICIENT_FUNDS: 'Kart bakiyesi veya limiti yetersiz. Kartınızdan tutar çekilmedi.',
  CARD_DECLINED: 'Banka ödemeyi reddetti. Kartınızdan tutar çekilmedi.',
  THREE_DS_FAILED: '3D Secure doğrulaması tamamlanamadı. Kartınızdan tutar çekilmedi.',
  USER_CANCELLED: 'Ödemeden vazgeçtiniz. Kartınızdan tutar çekilmedi.',
};
const paymentFailureNote = (code?: string) =>
  code && Object.hasOwn(PAYMENT_FAILURE_NOTES, code) ? PAYMENT_FAILURE_NOTES[code] : undefined;

/**
 * Sandbox PSP webhook işleyicisi.
 * - İmza: HMAC-SHA256, 5 dk tolerans, sabit zamanlı karşılaştırma (önce imza, sonra ayrıştırma).
 * - Tekrar: (provider, eventId) tekil; aynı olay ikinci kez gelirse hiçbir şey yapılmaz.
 * - Sıra dışı olaylar: ödeme kaydının durumu yalnız ileri gider (ör. captured sonra gelen authorized yok sayılır).
 * Olay kaydı ve tüm etkileri tek transaction'dadır: işlem başarısız olursa olay kaydedilmez, PSP yeniden gönderir.
 */
@Injectable()
export class WebhookService {
  private readonly log = new Logger('PaymentWebhook');

  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Env,
    private readonly transitions: BookingTransitions,
    private readonly saga: BookingSaga,
  ) {}

  async handle(
    rawBody: Buffer | string | undefined,
    signature: string | undefined,
  ): Promise<string> {
    const raw = rawBody ?? '';
    const nowSec = Math.floor(this.clock.now().getTime() / 1000);
    const check = verifyWebhookSignature(this.env.SANDBOX_WEBHOOK_SECRET, signature, raw, nowSec);
    if (!check.ok) {
      this.log.warn(`webhook imzası reddedildi: ${check.reason}`);
      webhookEvents.add(1, { result: 'rejected' });
      throw new ProblemException(
        401,
        'WEBHOOK_SIGNATURE_INVALID',
        'Webhook imzası doğrulanamadı',
        check.reason,
      );
    }
    let parsed: WebhookEvent;
    try {
      parsed = webhookEventSchema.parse(JSON.parse(raw.toString()));
    } catch {
      webhookEvents.add(1, { result: 'invalid_payload' });
      throw new ProblemException(400, 'INVALID_WEBHOOK_PAYLOAD', 'Webhook gövdesi geçersiz');
    }
    const result = await this.apply(parsed, sha256Hex(raw));
    webhookEvents.add(1, { result: result.toLowerCase(), type: parsed.type });
    return result;
  }

  private apply(event: WebhookEvent, payloadHash: string): Promise<string> {
    return txWithRetry(this.store, async (r) => {
      const now = this.clock.now();
      const id = newId('wh');
      const fresh = await r.tryInsertWebhookEvent({
        id,
        provider: 'sandbox',
        eventId: event.eventId,
        type: event.type,
        payloadHash,
        result: null,
        receivedAt: now,
      });
      if (!fresh) return 'DUPLICATE';
      const result = await this.dispatch(r, event);
      await r.updateWebhookEvent(id, { result });
      await writeAudit(
        r,
        now,
        PSP,
        'PAYMENT_WEBHOOK_RECEIVED',
        { type: 'booking', id: event.bookingId },
        {
          eventId: event.eventId,
          type: event.type,
          sessionId: event.sessionId,
          result,
        },
      );
      return result;
    });
  }

  private async dispatch(r: Repo, e: WebhookEvent): Promise<string> {
    if (e.type === 'refund.succeeded' || e.type === 'refund.failed') return this.refundEvent(r, e);
    const session = await r.findPaymentSession(e.sessionId);
    if (!session || session.bookingId !== e.bookingId) return 'UNKNOWN_SESSION';
    const payment = await r.findPaymentBySession(session.id);
    const booking = await r.findBooking(session.bookingId);
    if (!payment || !booking) return 'UNKNOWN_SESSION';
    if (
      e.amount &&
      (e.amount.amountMinor !== payment.amountMinor || e.amount.currency !== payment.currency)
    ) {
      await writeAudit(
        r,
        this.clock.now(),
        PSP,
        'PAYMENT_AMOUNT_MISMATCH',
        { type: 'booking', id: booking.id },
        {
          paymentId: payment.id,
          expected: payment.amountMinor,
          got: e.amount.amountMinor,
        },
      );
      if (e.type === 'payment.authorized' || e.type === 'payment.captured') {
        await this.markPaid(
          r,
          payment,
          e,
          e.type === 'payment.captured' ? 'CAPTURED' : 'AUTHORIZED',
        );
        await this.transitions.outbox(r, 'payment.compensate', booking.id, {
          paymentId: payment.id,
          reason: 'AMOUNT_MISMATCH',
        });
      }
      return 'AMOUNT_MISMATCH';
    }
    const occurredAt = new Date(e.occurredAt);
    switch (e.type) {
      case 'payment.authorized': {
        if (!['PENDING', 'FAILED'].includes(payment.status)) return 'OUT_OF_ORDER_IGNORED';
        const p = await this.markPaid(r, payment, e, 'AUTHORIZED');
        await r.updatePaymentSession(session.id, {
          status: 'COMPLETED',
          completedAt: this.clock.now(),
        });
        await this.saga.attachPayment(r, booking, p, 'AUTHORIZED', occurredAt);
        return 'APPLIED';
      }
      case 'payment.captured': {
        if (!['PENDING', 'FAILED', 'AUTHORIZED'].includes(payment.status))
          return 'OUT_OF_ORDER_IGNORED';
        const wasAuthorized = payment.status === 'AUTHORIZED';
        const p = await this.markPaid(r, payment, e, 'CAPTURED');
        await r.updatePaymentSession(session.id, {
          status: 'COMPLETED',
          completedAt: this.clock.now(),
        });
        if (!wasAuthorized) {
          // Tahsilat önce geldi (provizyonsuz akış veya sıra dışı olay).
          await this.saga.attachPayment(r, booking, p, 'CAPTURED', occurredAt);
        } else if (p.primary) {
          await this.saga.settle(r, booking.id);
        }
        return 'APPLIED';
      }
      case 'payment.failed': {
        if (payment.status !== 'PENDING') return 'OUT_OF_ORDER_IGNORED';
        await r.updatePayment(payment.id, {
          status: 'FAILED',
          failureCode: e.failureCode ?? 'UNKNOWN',
          pspReference: e.pspReference ?? payment.pspReference,
        });
        await r.updatePaymentSession(session.id, {
          status: 'COMPLETED',
          completedAt: this.clock.now(),
        });
        const hasPrimary = (await r.listPayments(booking.id)).some((p) => p.primary);
        if (booking.status === 'AWAITING_PAYMENT' && !hasPrimary) {
          await this.transitions.transition(r, booking, 'PAYMENT_FAILED', {
            actor: PSP,
            reason: e.failureCode ?? 'PAYMENT_FAILED',
            note: paymentFailureNote(e.failureCode),
            patch: { paymentStatus: 'FAILED' },
          });
          await this.transitions.outbox(r, 'notification.email', booking.id, {
            template: 'PAYMENT_FAILED',
          });
        }
        return 'APPLIED';
      }
      case 'payment.voided': {
        if (payment.status !== 'AUTHORIZED') return 'OUT_OF_ORDER_IGNORED';
        await r.updatePayment(payment.id, { status: 'VOIDED' });
        await this.saga.settle(r, booking.id);
        return 'APPLIED';
      }
    }
  }

  private async markPaid(
    r: Repo,
    payment: PaymentRow,
    e: WebhookEvent,
    status: 'AUTHORIZED' | 'CAPTURED',
  ): Promise<PaymentRow> {
    const patch: Partial<PaymentRow> = {
      status,
      pspReference: e.pspReference ?? payment.pspReference,
      failureCode: null,
      ...(status === 'CAPTURED' ? { capturedMinor: payment.amountMinor } : {}),
    };
    await r.updatePayment(payment.id, patch);
    return { ...payment, ...patch };
  }

  private async refundEvent(r: Repo, e: WebhookEvent): Promise<string> {
    if (!e.pspReference) return 'UNKNOWN_REFUND';
    const refund = await r.findRefundByPsp(e.pspReference);
    if (!refund || refund.bookingId !== e.bookingId) return 'UNKNOWN_REFUND';
    if (refund.status !== 'PENDING') return 'OUT_OF_ORDER_IGNORED';
    if (e.type === 'refund.succeeded') {
      await this.saga.completeRefund(r, refund.bookingId, refund.id, e.pspReference);
      return 'APPLIED';
    }
    await r.updateRefund(refund.id, { status: 'FAILED', updatedAt: this.clock.now() });
    const p = await r.findPayment(refund.paymentId);
    if (p)
      await r.updatePayment(p.id, {
        status: p.refundedMinor > 0 ? 'PARTIALLY_REFUNDED' : 'CAPTURED',
      });
    await this.saga.escalate(r, refund.bookingId, 'REFUND_FAILED', { refundId: refund.id });
    return 'APPLIED';
  }
}
