import {
  ACCOUNT_EMAIL_TOPIC,
  accountEmailAad,
  AccountEmailPayload,
} from '../../notifications/account-email';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK, Clock } from '../../../common/clock';
import { PII_CIPHER, PiiCipher } from '../../../common/security/pii-cipher';
import { writeAudit } from '../../audit/audit';
import type { TemplateId } from '../../notifications/templates';
import { NotificationService } from '../../notifications/notification.service';
import type { Traveller } from '../../provider-adapters/adapter.types';
import { ProviderError } from '../../provider-adapters/provider-error';
import { PROVIDER_REGISTRY, ProviderRegistry } from '../../provider-adapters/provider-registry';
import {
  GatewayUnavailableError,
  PAYMENT_GATEWAY,
  PaymentGateway,
} from '../../payment/sandbox-gateway';
import { Repo, STORE, Store, txWithRetry } from '../../store/store';
import type { BookingRow, OutboxRow, PaymentRow } from '../../store/store.types';
import { BOOKING_CONFIG, BookingConfig } from '../booking.config';
import type { BookingPii } from '../booking.pii';
import { Actor, canTransition, TERMINAL } from '../state-machine';
import { BookingTransitions, OutboxTopic, SYSTEM } from '../transitions';
import { HandlerResult, OutboxHandler, RetryableError } from './outbox.types';

/** Bu sağlayıcı hata kodlarında istek sağlayıcıya hiç gitmedi: yeniden denemek güvenli. */
const NOT_SENT = new Set(['CIRCUIT_OPEN', 'RATE_LIMITED']);
/** Kesin ret: rezervasyon oluşmadı. */
const DEFINITE_FAILURE = new Set(['UNAVAILABLE', 'BAD_REQUEST', 'NOT_FOUND']);
/** Sonucu bilinmiyor (zaman aşımı): otomatik tekrar YOK, manuel mutabakat. */

/**
 * Rezervasyon saga'sı: outbox olaylarını işleyen adımlar ve telafiler.
 * - Sağlayıcı book/hold/cancel asla otomatik tekrarlanmaz; book'a idempotency anahtarı verilir.
 * - Tahsilat yalnız sağlayıcı kesin onayından (PNR/voucher) sonra yapılır.
 * - Başarısız rezervasyonda provizyon iptal (void) edilir, tahsil edilmişse iade edilir.
 * - Sonucu belirsiz adımlar REQUIRES_MANUAL_REVIEW'a düşer (manuel mutabakat kuyruğu).
 */
@Injectable()
export class BookingSaga {
  private readonly log = new Logger('BookingSaga');

  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(PII_CIPHER) private readonly pii: PiiCipher,
    @Inject(PROVIDER_REGISTRY) private readonly registry: ProviderRegistry,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
    @Inject(BOOKING_CONFIG) private readonly config: BookingConfig,
    private readonly transitions: BookingTransitions,
    private readonly notifications: NotificationService,
  ) {}

  handlers(): Record<OutboxTopic, OutboxHandler> {
    return {
      'booking.provider_book': (e) => this.providerBook(e),
      'booking.provider_poll': (e) => this.providerPoll(e),
      'booking.fulfill': (e) => this.fulfill(e),
      'booking.provider_cancel': (e) => this.providerCancel(e),
      'payment.capture': (e) => this.capture(e),
      'payment.compensate': (e) => this.compensate(e),
      'notification.email': (e) => this.notify(e),
      'notification.account_email': (e) => this.notifyAccount(e),
    };
  }

  // ======================================================== tx içi ortak adımlar

  /**
   * Ödeme (provizyon veya tahsilat) rezervasyona bağlanır. Rezervasyon ödenebilir değilse (süresi dolmuş,
   * iptal edilmiş, zaten ödenmiş: çift ödeme) ödeme telafi kuyruğuna gönderilir.
   */
  async attachPayment(
    r: Repo,
    booking: BookingRow,
    payment: PaymentRow,
    kind: 'AUTHORIZED' | 'CAPTURED',
    occurredAt: Date,
  ): Promise<void> {
    const payments = await r.listPayments(booking.id);
    const hasPrimary = payments.some((p) => p.primary && p.id !== payment.id);
    const inTime = !booking.expiresAt || occurredAt <= booking.expiresAt;
    const payable =
      ['AWAITING_PAYMENT', 'PAYMENT_FAILED'].includes(booking.status) && inTime && !hasPrimary;
    if (!payable) {
      await this.transitions.outbox(r, 'payment.compensate', booking.id, {
        paymentId: payment.id,
        reason: hasPrimary ? 'DUPLICATE_PAYMENT' : 'BOOKING_NOT_PAYABLE',
      });
      await writeAudit(
        r,
        this.clock.now(),
        SYSTEM,
        'PAYMENT_REJECTED_FOR_BOOKING',
        {
          type: 'booking',
          id: booking.id,
        },
        { paymentId: payment.id, bookingStatus: booking.status, duplicate: hasPrimary, inTime },
      );
      return;
    }
    await r.updatePayment(payment.id, { primary: true });
    let b = booking;
    if (kind === 'AUTHORIZED') {
      b = await this.transitions.transition(r, b, 'PAYMENT_AUTHORIZED', {
        actor: { type: 'PSP', id: 'sandbox' },
        reason: 'PAYMENT_AUTHORIZED',
        patch: { paymentStatus: 'AUTHORIZED' },
        data: { paymentId: payment.id },
      });
    }
    b = await this.transitions.transition(r, b, 'BOOKING_PENDING', {
      actor: SYSTEM,
      reason: kind === 'CAPTURED' ? 'PAYMENT_CAPTURED_FIRST' : 'PAYMENT_AUTHORIZED',
      patch: { paymentStatus: kind },
      data: { paymentId: payment.id },
    });
    await this.transitions.outbox(r, 'booking.provider_book', b.id, {}, { maxAttempts: 5 });
  }

  /** Telafisi biten ödemelerden sonra rezervasyonu REFUNDED yapar (gerekirse). */
  async settle(r: Repo, bookingId: string): Promise<void> {
    const b = await r.findBooking(bookingId);
    if (!b) return;
    const payments = await r.listPayments(bookingId);
    const primary = payments.find((p) => p.primary);
    const refunds = await r.listRefunds(bookingId);
    if (refunds.some((x) => x.status === 'PENDING')) return;
    const paymentStatus = primary?.status ?? b.paymentStatus;
    if (b.status !== 'VOID_OR_REFUND_PENDING') {
      if (paymentStatus !== b.paymentStatus)
        await r.updateBooking(b.id, b.version, { paymentStatus });
      return;
    }
    if (primary && !['VOIDED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'FAILED'].includes(primary.status))
      return;
    const refunded = primary ? primary.refundedMinor : 0;
    await this.transitions.transition(r, b, 'REFUNDED', {
      actor: SYSTEM,
      reason: primary?.status === 'VOIDED' ? 'PAYMENT_VOIDED' : 'PAYMENT_REFUNDED',
      patch: { paymentStatus },
    });
    const cancelled = (await r.listCancellations(bookingId)).find((c) => c.status === 'APPROVED');
    if (cancelled) {
      await r.updateCancellation(cancelled.id, {
        status: 'COMPLETED',
        updatedAt: this.clock.now(),
      });
    }
    await this.queueEmail(r, bookingId, cancelled ? 'BOOKING_CANCELLED' : 'REFUND_ISSUED', {
      amountMinor: primary?.status === 'VOIDED' ? (primary?.amountMinor ?? 0) : refunded,
    });
  }

  /** Rezervasyonu manuel incelemeye alır (mutabakat kuyruğu) ve kullanıcıyı bilgilendirir. */
  async escalate(r: Repo, bookingId: string, reason: string, data: object = {}): Promise<void> {
    const b = await r.findBooking(bookingId);
    if (!b || TERMINAL.has(b.status) || b.status === 'REQUIRES_MANUAL_REVIEW') return;
    if (!canTransition(b.status, 'REQUIRES_MANUAL_REVIEW', SYSTEM)) {
      await writeAudit(
        r,
        this.clock.now(),
        SYSTEM,
        'MANUAL_REVIEW_NEEDED',
        { type: 'booking', id: bookingId },
        {
          reason,
          status: b.status,
          ...data,
        },
      );
      return;
    }
    await this.transitions.transition(r, b, 'REQUIRES_MANUAL_REVIEW', {
      actor: SYSTEM,
      reason,
      data,
    });
    await this.queueEmail(r, bookingId, 'UNDER_REVIEW');
  }

  /** Sağlayıcı reddetti: BOOKING_FAILED → VOID_OR_REFUND_PENDING + telafi. */
  private async failAndCompensate(r: Repo, booking: BookingRow, reason: string): Promise<void> {
    let b = await this.transitions.transition(r, booking, 'BOOKING_FAILED', {
      actor: SYSTEM,
      reason,
    });
    const primary = (await r.listPayments(b.id)).find((p) => p.primary);
    if (!primary) {
      await this.escalate(r, b.id, 'NO_PRIMARY_PAYMENT');
      return;
    }
    b = await this.transitions.transition(r, b, 'VOID_OR_REFUND_PENDING', {
      actor: SYSTEM,
      reason: 'COMPENSATE_FAILED_BOOKING',
      patch: { paymentStatus: primary.status === 'CAPTURED' ? 'REFUND_PENDING' : primary.status },
    });
    await this.transitions.outbox(r, 'payment.compensate', b.id, {
      paymentId: primary.id,
      reason: 'BOOKING_FAILED',
    });
    await this.queueEmail(r, b.id, 'BOOKING_FAILED');
  }

  /**
   * Sağlayıcı kesin onayı (PNR/voucher) → CONFIRMED ve tahsilat adımı. Personel manuel mutabakatta
   * (REQUIRES_MANUAL_REVIEW → CONFIRMED) aynı yolu kendi kimliği ve gerekçesiyle kullanır.
   */
  async confirm(
    r: Repo,
    booking: BookingRow,
    pb: { providerReference: string; totalMinor: number; currency: string },
    by: { actor: Actor; reason: string; data?: object } = {
      actor: SYSTEM,
      reason: 'PROVIDER_CONFIRMED',
    },
  ): Promise<void> {
    let b = await this.transitions.transition(r, booking, 'CONFIRMED', {
      actor: by.actor,
      reason: by.reason,
      data: by.data,
      patch: {
        providerReference: pb.providerReference,
        providerBookingRef: pb.providerReference,
        providerTotalMinor: pb.totalMinor,
        providerCurrency: pb.currency,
      },
    });
    await this.queueEmail(r, b.id, 'BOOKING_CONFIRMED');
    const primary = (await r.listPayments(b.id)).find((p) => p.primary);
    if (primary?.status === 'CAPTURED') {
      // Provizyonsuz akış: tahsilat zaten yapılmıştı.
      b = await this.transitions.transition(r, b, 'CAPTURED', {
        actor: SYSTEM,
        reason: 'ALREADY_CAPTURED',
        patch: { paymentStatus: 'CAPTURED' },
      });
      await this.transitions.outbox(r, 'booking.fulfill', b.id, {});
    } else if (primary) {
      await this.transitions.outbox(
        r,
        'payment.capture',
        b.id,
        { paymentId: primary.id },
        { maxAttempts: 6 },
      );
    } else {
      await this.escalate(r, b.id, 'NO_PRIMARY_PAYMENT');
    }
  }

  queueEmail(
    r: Repo,
    bookingId: string,
    template: TemplateId,
    extra: { amountMinor?: number } = {},
  ) {
    return this.transitions.outbox(r, 'notification.email', bookingId, { template, ...extra });
  }

  // ======================================================== outbox adımları

  private async providerBook(event: OutboxRow): Promise<HandlerResult> {
    const id = event.aggregateId;
    const start = await txWithRetry(this.store, async (r) => {
      const b = await r.findBooking(id);
      if (!b || b.status !== 'BOOKING_PENDING') return null;
      if (b.bookAttemptedAt && !b.providerBookingRef) {
        // Önceki deneme sonuçsuz kaldı (süreç çöktü?). Book asla otomatik tekrarlanmaz.
        await this.escalate(r, id, 'BOOK_OUTCOME_UNKNOWN');
        return null;
      }
      if (b.providerBookingRef) return null;
      const now = this.clock.now();
      const updated = await r.updateBooking(b.id, b.version, {
        bookAttemptedAt: now,
        updatedAt: now,
      });
      await writeAudit(
        r,
        now,
        SYSTEM,
        'PROVIDER_BOOK_STARTED',
        { type: 'booking', id },
        {
          providerId: b.providerId,
          holdId: b.holdId,
        },
      );
      return updated;
    });
    if (!start) return;
    const adapter = this.registry.get(start.providerId);
    if (!adapter) {
      await txWithRetry(this.store, async (r) =>
        this.failAndCompensate(r, (await r.findBooking(id))!, 'PROVIDER_NOT_FOUND'),
      );
      return;
    }
    let result;
    try {
      result = await adapter.book({
        providerOfferRef: start.providerOfferRef,
        ...(start.holdId && start.holdExpiresAt && start.holdExpiresAt > this.clock.now()
          ? { holdId: start.holdId }
          : {}),
        travellers: this.travellersOf(start),
        idempotencyKey: `bk:${id}:book`,
      });
    } catch (err) {
      const code = err instanceof ProviderError ? err.code : 'INVALID_RESPONSE';
      if (NOT_SENT.has(code)) {
        // İstek sağlayıcıya ulaşmadı: denemeyi geri al ve outbox geri çekilmesiyle yeniden dene.
        await txWithRetry(this.store, async (r) => {
          const b = (await r.findBooking(id))!;
          await r.updateBooking(b.id, b.version, { bookAttemptedAt: null });
        });
        throw new RetryableError(`book gönderilmedi: ${code}`);
      }
      await txWithRetry(this.store, async (r) => {
        const b = (await r.findBooking(id))!;
        if (DEFINITE_FAILURE.has(code)) await this.failAndCompensate(r, b, `PROVIDER_${code}`);
        else await this.escalate(r, id, 'BOOK_OUTCOME_UNKNOWN', { providerError: code });
      });
      return;
    }
    await txWithRetry(this.store, async (r) => {
      const b = (await r.findBooking(id))!;
      if (b.status !== 'BOOKING_PENDING') return;
      if (result.kind === 'unsupported')
        return this.failAndCompensate(r, b, 'PROVIDER_BOOK_UNSUPPORTED');
      const pb = result.value;
      if (pb.status === 'CONFIRMED' && pb.providerReference) {
        return this.confirm(r, b, {
          providerReference: pb.providerReference,
          totalMinor: pb.totalMinor,
          currency: pb.currency,
        });
      }
      if ((pb.status === 'PENDING' || pb.status === 'CONFIRMED') && pb.providerReference) {
        // Geç gelen onay: PNR/voucher kesinleşmeden CONFIRMED yok; periyodik kontrol planlanır.
        await r.updateBooking(b.id, b.version, {
          providerBookingRef: pb.providerReference,
          pollCount: 0,
        });
        await writeAudit(
          r,
          this.clock.now(),
          SYSTEM,
          'PROVIDER_BOOKING_PENDING',
          { type: 'booking', id },
          {
            providerBookingRef: pb.providerReference,
          },
        );
        await this.transitions.outbox(
          r,
          'booking.provider_poll',
          id,
          {},
          {
            delayMs: this.config.pollIntervalMs,
            maxAttempts: 10,
          },
        );
        return;
      }
      if (pb.status === 'PENDING' || pb.status === 'CONFIRMED') {
        return this.escalate(r, id, 'PROVIDER_PENDING_WITHOUT_REFERENCE');
      }
      return this.failAndCompensate(r, b, `PROVIDER_${pb.status}`);
    });
  }

  private async providerPoll(event: OutboxRow): Promise<HandlerResult> {
    const id = event.aggregateId;
    const b = await this.store.tx((r) => r.findBooking(id));
    if (!b || b.status !== 'BOOKING_PENDING' || !b.providerBookingRef) return;
    const adapter = this.registry.get(b.providerId);
    if (!adapter) return;
    let res;
    try {
      res = await adapter.getBooking(b.providerBookingRef);
    } catch (err) {
      throw new RetryableError(`getBooking: ${(err as Error).message}`);
    }
    return txWithRetry(this.store, async (r): Promise<HandlerResult> => {
      const cur = (await r.findBooking(id))!;
      if (cur.status !== 'BOOKING_PENDING') return;
      if (res.kind === 'unsupported') {
        await this.escalate(r, id, 'PROVIDER_GET_BOOKING_UNSUPPORTED');
        return;
      }
      const pb = res.value;
      if (pb.status === 'CONFIRMED' && pb.providerReference) {
        await this.confirm(r, cur, {
          providerReference: pb.providerReference,
          totalMinor: pb.totalMinor,
          currency: pb.currency,
        });
        return;
      }
      if (pb.status === 'FAILED' || pb.status === 'CANCELLED') {
        await this.failAndCompensate(r, cur, `PROVIDER_${pb.status}`);
        return;
      }
      const pollCount = cur.pollCount + 1;
      if (pollCount >= this.config.pollMax) {
        await r.updateBooking(cur.id, cur.version, { pollCount });
        await this.escalate(r, id, 'LATE_CONFIRMATION_TIMEOUT', { polls: pollCount });
        return;
      }
      await r.updateBooking(cur.id, cur.version, { pollCount });
      return { rescheduleInMs: this.config.pollIntervalMs };
    });
  }

  private async capture(event: OutboxRow): Promise<HandlerResult> {
    const id = event.aggregateId;
    const paymentId = String(event.payload.paymentId);
    const ctx = await this.store.tx(async (r) => ({
      b: await r.findBooking(id),
      p: await r.findPayment(paymentId),
    }));
    if (!ctx.b || !ctx.p || ctx.b.status !== 'CONFIRMED') return;
    if (ctx.p.status === 'AUTHORIZED') {
      let outcome;
      try {
        outcome = await this.gateway.capture(
          ctx.p.pspReference!,
          ctx.p.amountMinor,
          `pay:${paymentId}:capture`,
        );
      } catch (err) {
        if (err instanceof GatewayUnavailableError) throw new RetryableError(err.message);
        throw err;
      }
      if (outcome.status === 'FAILED') {
        await txWithRetry(this.store, (r) =>
          this.escalate(r, id, 'CAPTURE_DECLINED', { paymentId, code: outcome.code }),
        );
        return;
      }
    }
    await txWithRetry(this.store, async (r) => {
      const p = (await r.findPayment(paymentId))!;
      if (p.status === 'AUTHORIZED') {
        await r.updatePayment(p.id, { status: 'CAPTURED', capturedMinor: p.amountMinor });
      }
      const b = (await r.findBooking(id))!;
      if (b.status !== 'CONFIRMED') return;
      await this.transitions.transition(r, b, 'CAPTURED', {
        actor: SYSTEM,
        reason: 'PAYMENT_CAPTURED',
        patch: { paymentStatus: 'CAPTURED' },
        data: { paymentId },
      });
      await this.transitions.outbox(r, 'booking.fulfill', id, {});
    });
  }

  /** E-bilet/voucher bildirimi kaydedilir ve aynı transaction'da FULFILLED olur. */
  private async fulfill(event: OutboxRow): Promise<HandlerResult> {
    await txWithRetry(this.store, async (r) => {
      const b = await r.findBooking(event.aggregateId);
      if (!b || b.status !== 'CAPTURED') return;
      await this.notifications.record(r, b, 'E_TICKET_ISSUED');
      await this.transitions.transition(r, b, 'FULFILLED', {
        actor: SYSTEM,
        reason: 'E_TICKET_SENT',
      });
    });
  }

  /** Telafi: provizyon iptali (void) veya iade. Tekrar çalıştırmaya dayanıklı (idempotent). */
  private async compensate(event: OutboxRow): Promise<HandlerResult> {
    const paymentId = String(event.payload.paymentId);
    const reason = String(event.payload.reason ?? 'COMPENSATION');
    const p = await this.store.tx((r) => r.findPayment(paymentId));
    if (!p) return;
    // Personel iadesinde (onaylı) iade kaydı önceden vardır; aksi halde kimlik olay kimliğinden türetilir.
    const refundId =
      typeof event.payload.refundId === 'string'
        ? event.payload.refundId
        : `rf_${event.id.slice(3)}`;
    try {
      if (p.status === 'AUTHORIZED') {
        const out = await this.gateway.void(p.pspReference!, `pay:${p.id}:void`);
        await txWithRetry(this.store, async (r) => {
          if (out.status === 'FAILED') {
            await this.escalate(r, p.bookingId, 'VOID_DECLINED', { paymentId, code: out.code });
            return;
          }
          await r.updatePayment(p.id, { status: 'VOIDED' });
          await writeAudit(
            r,
            this.clock.now(),
            SYSTEM,
            'PAYMENT_VOIDED',
            { type: 'booking', id: p.bookingId },
            {
              paymentId,
              reason,
            },
          );
          await this.settle(r, p.bookingId);
        });
        return;
      }
      if (p.status === 'CAPTURED' || p.status === 'PARTIALLY_REFUNDED') {
        const remaining = p.capturedMinor - p.refundedMinor;
        const amount = Math.min(remaining, Number(event.payload.amountMinor ?? remaining));
        if (amount <= 0) return;
        const existing = (await this.store.tx((r) => r.listRefunds(p.bookingId))).find(
          (x) => x.id === refundId,
        );
        if (existing && existing.status !== 'PENDING') return;
        if (!existing) {
          await this.store.tx(async (r) => {
            const now = this.clock.now();
            await r.insertRefund({
              id: refundId,
              bookingId: p.bookingId,
              paymentId,
              amountMinor: amount,
              currency: p.currency,
              status: 'PENDING',
              reason,
              pspReference: null,
              requestedBy: null,
              decidedBy: null,
              decidedAt: null,
              note: null,
              createdAt: now,
              updatedAt: now,
            });
            await r.updatePayment(p.id, { status: 'REFUND_PENDING' });
          });
        }
        const out = await this.gateway.refund(p.pspReference!, amount, refundId);
        await txWithRetry(this.store, async (r) => {
          const now = this.clock.now();
          if (out.status === 'FAILED') {
            await r.updateRefund(refundId, { status: 'FAILED', updatedAt: now });
            await r.updatePayment(p.id, { status: p.status });
            await this.escalate(r, p.bookingId, 'REFUND_DECLINED', { paymentId, code: out.code });
            return;
          }
          if (out.status === 'PENDING') {
            await r.updateRefund(refundId, { pspReference: out.refundReference, updatedAt: now });
            return;
          }
          await this.completeRefund(r, p.bookingId, refundId, out.refundReference);
        });
      }
    } catch (err) {
      if (err instanceof GatewayUnavailableError) throw new RetryableError(err.message);
      throw err;
    }
  }

  /** İade başarıyla sonuçlandı (senkron yanıt veya refund.succeeded webhook'u). */
  async completeRefund(
    r: Repo,
    bookingId: string,
    refundId: string,
    pspReference: string | null,
  ): Promise<void> {
    const refund = (await r.listRefunds(bookingId)).find((x) => x.id === refundId);
    if (!refund || refund.status !== 'PENDING') return;
    const now = this.clock.now();
    await r.updateRefund(refund.id, {
      status: 'SUCCEEDED',
      pspReference: pspReference ?? refund.pspReference,
      updatedAt: now,
    });
    const p = (await r.findPayment(refund.paymentId))!;
    const refundedMinor = p.refundedMinor + refund.amountMinor;
    await r.updatePayment(p.id, {
      refundedMinor,
      status: refundedMinor >= p.capturedMinor ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
    });
    await writeAudit(
      r,
      now,
      SYSTEM,
      'REFUND_SUCCEEDED',
      { type: 'booking', id: bookingId },
      {
        refundId,
        paymentId: p.id,
        amountMinor: refund.amountMinor,
      },
    );
    if (refund.requestedBy) {
      // Personel iadesi (rezervasyon durumu değişmez): kullanıcıyı ayrıca bilgilendir.
      await this.queueEmail(r, bookingId, 'REFUND_ISSUED', { amountMinor: refund.amountMinor });
    }
    await this.settle(r, bookingId);
  }

  /** Sağlayıcı iptali (cancel asla otomatik tekrarlanmaz) ve iade tutarının hesaplanması. */
  private async providerCancel(event: OutboxRow): Promise<HandlerResult> {
    const id = event.aggregateId;
    const cancellationId = String(event.payload.cancellationId);
    const b = await this.store.tx((r) => r.findBooking(id));
    if (!b || b.status !== 'CANCELLATION_REQUESTED') return;
    const adapter = this.registry.get(b.providerId);
    const ref = b.providerReference ?? b.providerBookingRef;
    let res;
    try {
      if (!adapter || !ref) throw new Error('sağlayıcı veya referans yok');
      res = await adapter.cancel(ref, `bk:${id}:cancel:${cancellationId}`);
    } catch (err) {
      await txWithRetry(this.store, async (r) => {
        await r.updateCancellation(cancellationId, {
          status: 'IN_REVIEW',
          updatedAt: this.clock.now(),
        });
        await this.escalate(r, id, 'PROVIDER_CANCEL_FAILED', {
          error: err instanceof ProviderError ? err.code : 'UNKNOWN',
        });
      });
      return;
    }
    await txWithRetry(this.store, async (r) => {
      const cur = (await r.findBooking(id))!;
      const c = (await r.findCancellation(cancellationId))!;
      const now = this.clock.now();
      if (cur.status !== 'CANCELLATION_REQUESTED') return;
      if (res.kind === 'unsupported') {
        await r.updateCancellation(c.id, { status: 'IN_REVIEW', updatedAt: now });
        await this.escalate(r, id, 'PROVIDER_CANCEL_UNSUPPORTED');
        return;
      }
      if (res.value.status === 'REJECTED') {
        await r.updateCancellation(c.id, { status: 'REJECTED', updatedAt: now });
        await this.transitions.transition(
          r,
          cur,
          c.previousStatus === 'CAPTURED' ? 'CAPTURED' : 'FULFILLED',
          {
            actor: SYSTEM,
            reason: 'PROVIDER_CANCEL_REJECTED',
            note: 'Sağlayıcı iptal talebini kabul etmedi; rezervasyonunuz geçerli.',
          },
        );
        return;
      }
      // İade tutarı: sağlayıcının iade edilebilir oranı, tahsil edilen TL tutara uygulanır (kur farkı yok).
      const primary = (await r.listPayments(id)).find((p) => p.primary);
      const paid = primary ? primary.capturedMinor - primary.refundedMinor : 0;
      const providerTotal = cur.providerTotalMinor ?? 0;
      const refundMinor =
        providerTotal > 0
          ? Math.min(paid, Math.floor((cur.totalMinor * res.value.refundableMinor) / providerTotal))
          : 0;
      await writeAudit(
        r,
        now,
        SYSTEM,
        'PROVIDER_CANCELLED',
        { type: 'booking', id },
        {
          cancellationId,
          providerRefundableMinor: res.value.refundableMinor,
          providerCurrency: res.value.currency,
          refundMinor,
        },
      );
      if (refundMinor > 0 && primary) {
        await r.updateCancellation(c.id, {
          status: 'APPROVED',
          estimatedRefundMinor: refundMinor,
          updatedAt: now,
        });
        await this.transitions.transition(r, cur, 'VOID_OR_REFUND_PENDING', {
          actor: SYSTEM,
          reason: 'CANCELLATION_REFUND',
          patch: { paymentStatus: 'REFUND_PENDING' },
        });
        await this.transitions.outbox(r, 'payment.compensate', id, {
          paymentId: primary.id,
          amountMinor: refundMinor,
          reason: 'CANCELLATION',
        });
        return;
      }
      await r.updateCancellation(c.id, {
        status: 'COMPLETED',
        estimatedRefundMinor: 0,
        updatedAt: now,
      });
      await this.transitions.transition(r, cur, 'CANCELLED', {
        actor: SYSTEM,
        reason: 'CANCELLED_NO_REFUND',
      });
      await this.queueEmail(r, id, 'BOOKING_CANCELLED', { amountMinor: 0 });
    });
  }

  private async notify(event: OutboxRow): Promise<HandlerResult> {
    await this.store.tx(async (r) => {
      const b = await r.findBooking(event.aggregateId);
      if (!b) return;
      const amount = event.payload.amountMinor;
      await this.notifications.record(r, b, event.payload.template as TemplateId, {
        ...(typeof amount === 'number' ? { amountMinor: amount } : {}),
      });
    });
  }

  /** Hesap e-postası (parola sıfırlama vb.): kullanıcı silinmiş/devre dışıysa sessizce atlanır. */
  private async notifyAccount(event: OutboxRow): Promise<HandlerResult> {
    const p = event.payload as unknown as AccountEmailPayload;
    await this.store.tx(async (r) => {
      const user = await r.findUserById(event.aggregateId);
      if (!user || user.disabledAt) return;
      await this.notifications.recordAccount(r, user, p.template, {
        ...(p.linkCipher
          ? { link: this.pii.decrypt(p.linkCipher, accountEmailAad(event.aggregateId)) }
          : {}),
        ...(p.validMinutes ? { validMinutes: p.validMinutes } : {}),
      });
    });
  }

  /** Dead-letter: deneme hakkı biten olay manuel incelemeye düşer. */
  async onDeadLetter(event: OutboxRow, error: string): Promise<void> {
    await txWithRetry(this.store, async (r) => {
      await writeAudit(
        r,
        this.clock.now(),
        SYSTEM,
        'OUTBOX_DEAD_LETTER',
        { type: 'outbox', id: event.id },
        {
          topic: event.topic,
          aggregateId: event.aggregateId,
          attempts: event.attempts,
          error: error.slice(0, 200),
        },
      );
      // Bildirim olayları rezervasyonu manuel incelemeye düşürmez (hesap e-postasında aggregate kullanıcıdır).
      if (event.topic !== 'notification.email' && event.topic !== ACCOUNT_EMAIL_TOPIC) {
        await this.escalate(r, event.aggregateId, 'OUTBOX_DEAD_LETTER', { topic: event.topic });
      }
    });
  }

  private travellersOf(b: BookingRow): Traveller[] {
    const pii = this.pii.decryptJson<BookingPii>(b.piiCipher, `booking:${b.id}`);
    if (pii.travellers) {
      return pii.travellers.map((t) => ({
        type: t.type,
        givenName: t.firstName,
        familyName: t.lastName,
        birthDate: t.birthDate,
      }));
    }
    return (pii.guests ?? []).map((g) => ({
      type: g.type === 'ADULT' ? 'ADT' : 'CHD',
      givenName: g.firstName,
      familyName: g.lastName,
      birthDate: '',
    }));
  }
}
