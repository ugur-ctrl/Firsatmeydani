import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { newId } from '../../common/ids';
import { writeAudit } from '../audit/audit';
import type { BookingPatch, Repo } from '../store/store';
import type { BookingRow, BookingStatus, OutboxRow } from '../store/store.types';
import { bookingTransitions } from '../../observability/metrics';
import { Actor, assertTransition, STATUS_NOTES } from './state-machine';

export const SYSTEM: Actor = { type: 'SYSTEM', id: null };
export const PSP: Actor = { type: 'PSP', id: 'sandbox' };

export type OutboxTopic =
  | 'booking.provider_book'
  | 'booking.provider_poll'
  | 'booking.fulfill'
  | 'booking.provider_cancel'
  | 'payment.capture'
  | 'payment.compensate'
  | 'notification.email'
  | 'notification.account_email';

export interface OutboxOptions {
  delayMs?: number;
  maxAttempts?: number;
}

/**
 * Durum geçişlerinin tek yazım yolu: tabloyu denetler, iyimser kilitle günceller, BookingTransition ve
 * AuditEvent kaydını aynı transaction'da yazar. Yan etkiler outbox olayı olarak aynı transaction'a eklenir.
 */
@Injectable()
export class BookingTransitions {
  constructor(@Inject(CLOCK) private readonly clock: Clock) {}

  async transition(
    r: Repo,
    booking: BookingRow,
    to: BookingStatus,
    opts: { actor: Actor; reason?: string; note?: string; patch?: BookingPatch; data?: object },
  ): Promise<BookingRow> {
    const patch = opts.patch ?? {};
    const reference =
      patch.providerReference !== undefined ? patch.providerReference : booking.providerReference;
    assertTransition(booking.status, to, opts.actor, reference);
    const now = this.clock.now();
    const updated = await r.updateBooking(booking.id, booking.version, {
      ...patch,
      status: to,
      updatedAt: now,
    });
    await r.insertTransition({
      id: newId('tr'),
      bookingId: booking.id,
      fromStatus: booking.status,
      toStatus: to,
      actor: opts.actor.id ? `${opts.actor.type}:${opts.actor.id}` : opts.actor.type,
      reason: opts.reason ?? null,
      note: opts.note ?? STATUS_NOTES[to],
      at: now,
    });
    // Metrik yalnız commit sonrası sayılır (geri alınan veya yeniden denenen transaction sayılmaz).
    const from = booking.status;
    r.afterCommit(() => bookingTransitions.add(1, { from, to, actor: opts.actor.type }));
    await writeAudit(
      r,
      now,
      opts.actor,
      'BOOKING_STATUS_CHANGED',
      { type: 'booking', id: booking.id },
      {
        from: booking.status,
        to,
        reason: opts.reason ?? null,
        version: updated.version,
        ...(opts.data ?? {}),
      },
    );
    return updated;
  }

  /** İlk kayıt (DRAFT) için geçiş günlüğü. */
  async created(r: Repo, booking: BookingRow, actor: Actor): Promise<void> {
    await r.insertTransition({
      id: newId('tr'),
      bookingId: booking.id,
      fromStatus: null,
      toStatus: booking.status,
      actor: actor.id ? `${actor.type}:${actor.id}` : actor.type,
      reason: 'CREATED',
      note: STATUS_NOTES[booking.status],
      at: booking.createdAt,
    });
    await writeAudit(
      r,
      booking.createdAt,
      actor,
      'BOOKING_CREATED',
      {
        type: 'booking',
        id: booking.id,
      },
      {
        offerId: booking.offerId,
        providerId: booking.providerId,
        paymentFlow: booking.paymentFlow,
      },
    );
  }

  async outbox(
    r: Repo,
    topic: OutboxTopic,
    aggregateId: string,
    payload: Record<string, unknown>,
    opts: OutboxOptions = {},
  ): Promise<OutboxRow> {
    const now = this.clock.now();
    const row: OutboxRow = {
      id: newId('ob'),
      topic,
      aggregateId,
      payload,
      status: 'PENDING',
      attempts: 0,
      maxAttempts: opts.maxAttempts ?? 5,
      nextAttemptAt: new Date(now.getTime() + (opts.delayMs ?? 0)),
      lastError: null,
      createdAt: now,
      updatedAt: now,
    };
    await r.insertOutbox(row);
    return row;
  }
}
