import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { ProblemException } from '../../common/problem';
import { writeAudit } from '../audit/audit';
import { bookingNotFound, invalidState } from '../booking/booking.errors';
import { BookingSaga } from '../booking/saga/booking-saga';
import { canTransition, IllegalTransitionError } from '../booking/state-machine';
import { BookingTransitions } from '../booking/transitions';
import type { Principal } from '../identity/principal';
import { staffActions } from '../../observability/metrics';
import { OptimisticLockError, Repo, STORE, Store } from '../store/store';
import type { BookingRow, PaymentRow } from '../store/store.types';
import type { ResolveInput } from './admin.schemas';
import { staffActor, staffNote } from './staff-actor';

const MONEY_HELD = new Set(['AUTHORIZED', 'CAPTURED', 'PARTIALLY_REFUNDED', 'REFUND_PENDING']);

const conflict = (code: string, title: string, detail: string) =>
  new ProblemException(409, code, title, detail);

/**
 * Manuel mutabakat: REQUIRES_MANUAL_REVIEW durumundaki rezervasyonun `staffOnly` geçişleri. Her geçiş
 * zorunlu gerekçe ile yapılır; gerekçe (PII maskeli) audit kaydına yazılır, müşteriye görünen zaman çizelgesi
 * notu standart metindir. Para güvenliği kuralları:
 * - CONFIRMED yalnız PNR/voucher ile; ardından normal tahsilat adımı çalışır.
 * - CAPTURED/FULFILLED yalnız asıl ödeme gerçekten tahsil edilmişse.
 * - CANCELLED/FAILED/REFUNDED, ödeme kuruluşunda bekleyen/tutulan para varken yapılamaz
 *   (önce VOID_OR_REFUND_PENDING ile telafi).
 */
@Injectable()
export class StaffResolutionService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly transitions: BookingTransitions,
    private readonly saga: BookingSaga,
  ) {}

  async resolve(principal: Principal, bookingId: string, input: ResolveInput) {
    const actor = staffActor(principal);
    const note = staffNote(input.reason);
    try {
      await this.store.tx(async (r) => {
        const b = await r.findBooking(bookingId);
        if (!b) throw bookingNotFound();
        if (input.expectedVersion !== undefined && input.expectedVersion !== b.version) {
          throw new OptimisticLockError('booking', b.id);
        }
        if (
          b.status !== 'REQUIRES_MANUAL_REVIEW' ||
          !canTransition(b.status, input.toStatus, actor)
        ) {
          throw invalidState(
            b.status,
            `Bu rezervasyon için ${input.toStatus} çözümü uygulanamaz (güncel durum: ${b.status}).`,
          );
        }
        const primary = (await r.listPayments(b.id)).find((p) => p.primary) ?? null;
        await this.apply(r, b, primary, input, { actor, note });
        await writeAudit(
          r,
          this.clock.now(),
          actor,
          'STAFF_RESOLUTION',
          { type: 'booking', id: b.id },
          { from: b.status, to: input.toStatus, note },
        );
      });
    } catch (err) {
      if (err instanceof OptimisticLockError) {
        throw conflict(
          'BOOKING_VERSION_CONFLICT',
          'Rezervasyon bu arada değişti',
          'Güncel durumu yeniden yükleyip kararınızı tekrar gözden geçirin.',
        );
      }
      if (err instanceof IllegalTransitionError) {
        throw conflict('INVALID_BOOKING_STATE', 'Geçiş yapılamaz', err.message);
      }
      throw err;
    }
    staffActions.add(1, { action: 'resolve', to: input.toStatus });
  }

  private async apply(
    r: Repo,
    b: BookingRow,
    primary: PaymentRow | null,
    input: ResolveInput,
    by: { actor: ReturnType<typeof staffActor>; note: string },
  ): Promise<void> {
    const opts = { actor: by.actor, reason: 'STAFF_RESOLUTION', data: { note: by.note } };
    switch (input.toStatus) {
      case 'CONFIRMED': {
        const ref = input.providerReference?.toUpperCase() ?? b.providerReference;
        if (!ref) {
          throw new ProblemException(
            422,
            'VALIDATION_ERROR',
            'İstek doğrulanamadı',
            'Kesinleştirme için sağlayıcıdan doğrulanmış rezervasyon kodu (PNR/voucher) gerekli.',
            { errors: [{ path: 'providerReference', message: 'Zorunlu.' }] },
          );
        }
        if (!primary || !['AUTHORIZED', 'CAPTURED'].includes(primary.status)) {
          throw conflict(
            'PAYMENT_NOT_HELD',
            'Ödeme bulunamadı',
            'Kesinleştirme için provizyonu veya tahsilatı duran bir ödeme gerekli; aksi halde iptal/iade yolunu seçin.',
          );
        }
        await this.saga.confirm(
          r,
          b,
          {
            providerReference: ref,
            totalMinor: b.providerTotalMinor ?? b.totalMinor,
            currency: b.providerCurrency ?? b.currency,
          },
          opts,
        );
        return;
      }
      case 'CAPTURED':
      case 'FULFILLED': {
        if (!b.providerReference) {
          throw conflict(
            'PROVIDER_REFERENCE_MISSING',
            'Rezervasyon kodu yok',
            'Önce rezervasyonu PNR/voucher ile kesinleştirin (CONFIRMED).',
          );
        }
        if (primary?.status !== 'CAPTURED') {
          throw conflict(
            'PAYMENT_NOT_CAPTURED',
            'Tahsilat yok',
            'Ödeme kuruluşu kayıtlarında tahsilat görünmüyor; CAPTURED/FULFILLED seçilemez.',
          );
        }
        const next = await this.transitions.transition(r, b, input.toStatus, {
          ...opts,
          patch: { paymentStatus: 'CAPTURED' },
        });
        if (input.toStatus === 'CAPTURED') {
          await this.transitions.outbox(r, 'booking.fulfill', next.id, {});
        }
        return;
      }
      case 'VOID_OR_REFUND_PENDING': {
        if (
          !primary ||
          !['AUTHORIZED', 'CAPTURED', 'PARTIALLY_REFUNDED'].includes(primary.status)
        ) {
          throw conflict(
            'NOTHING_TO_COMPENSATE',
            'Telafi edilecek ödeme yok',
            'Provizyonu veya tahsilatı duran ödeme bulunmuyor.',
          );
        }
        await this.transitions.transition(r, b, 'VOID_OR_REFUND_PENDING', opts);
        await this.transitions.outbox(r, 'payment.compensate', b.id, {
          paymentId: primary.id,
          reason: 'STAFF_RESOLUTION',
        });
        return;
      }
      case 'REFUNDED':
      case 'CANCELLED':
      case 'FAILED': {
        const payments = await r.listPayments(b.id);
        const refunds = await r.listRefunds(b.id);
        if (
          payments.some((p) => MONEY_HELD.has(p.status)) ||
          refunds.some((x) => x.status === 'PENDING')
        ) {
          throw conflict(
            'MONEY_STILL_HELD',
            'Bekleyen ödeme var',
            'Ödeme kuruluşunda tutulan veya iadesi süren tutar varken bu sonuç seçilemez; önce iptal/iade (VOID_OR_REFUND_PENDING).',
          );
        }
        await this.transitions.transition(r, b, input.toStatus, opts);
        if (input.toStatus !== 'FAILED') {
          await this.saga.queueEmail(
            r,
            b.id,
            input.toStatus === 'REFUNDED' ? 'REFUND_ISSUED' : 'BOOKING_CANCELLED',
            { amountMinor: payments.find((p) => p.primary)?.refundedMinor ?? 0 },
          );
        }
        return;
      }
    }
  }
}
