import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { ProblemException } from '../../common/problem';
import { writeAudit } from '../audit/audit';
import { BookingSaga } from '../booking/saga/booking-saga';
import type { Principal } from '../identity/principal';
import { staffActions } from '../../observability/metrics';
import { STORE, Store, txWithRetry } from '../store/store';
import type { CancellationRequestRow } from '../store/store.types';
import { presentAdminCancellation } from './admin.presenter';
import type { CancellationDecisionInput } from './admin.schemas';
import { staffActor, staffNote } from './staff-actor';

type Status = CancellationRequestRow['status'];

/**
 * Karar tablosu. Değişiklik (CHANGE) talepleri: IN_REVIEW → APPROVED/REJECTED, APPROVED → COMPLETED.
 * İptal (CANCEL) talepleri normalde otomatik işlenir; sağlayıcı iptali başarısız olup incelemeye düşenler
 * (IN_REVIEW) personelce REJECTED veya (rezervasyon manuel mutabakatla çözüldükten sonra) COMPLETED yapılır.
 */
const DECISIONS: Record<
  CancellationRequestRow['type'],
  Partial<Record<Status, Partial<Record<CancellationDecisionInput['decision'], Status>>>>
> = {
  CHANGE: {
    IN_REVIEW: { APPROVE: 'APPROVED', REJECT: 'REJECTED' },
    RECEIVED: { APPROVE: 'APPROVED', REJECT: 'REJECTED' },
    APPROVED: { COMPLETE: 'COMPLETED', REJECT: 'REJECTED' },
  },
  CANCEL: {
    IN_REVIEW: { REJECT: 'REJECTED', COMPLETE: 'COMPLETED' },
  },
};

@Injectable()
export class AdminRequestsService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly saga: BookingSaga,
  ) {}

  async list(
    statuses: Status[] | undefined,
    type: CancellationRequestRow['type'] | undefined,
    cursor: string | null,
    limit: number,
  ) {
    const page = await this.store.tx((r) =>
      r.listCancellationsByStatus(
        statuses ?? ['RECEIVED', 'IN_REVIEW', 'APPROVED'],
        type ?? null,
        cursor,
        limit,
      ),
    );
    return { items: page.items.map(presentAdminCancellation), nextCursor: page.nextCursor };
  }

  async decide(principal: Principal, id: string, input: CancellationDecisionInput) {
    const actor = staffActor(principal);
    const note = staffNote(input.note);
    const row = await txWithRetry(this.store, async (r) => {
      const c = /^cr_[0-9A-Za-z]{10,40}$/.test(id) ? await r.findCancellation(id) : null;
      if (!c) {
        throw new ProblemException(404, 'CANCELLATION_NOT_FOUND', 'Talep bulunamadı');
      }
      const next = DECISIONS[c.type][c.status]?.[input.decision];
      if (!next) {
        throw new ProblemException(
          409,
          'INVALID_REQUEST_STATE',
          'Talep bu karar için uygun durumda değil',
          `${c.type} talebi ${c.status} durumunda; ${input.decision} uygulanamaz.`,
        );
      }
      const now = this.clock.now();
      const patch: Partial<CancellationRequestRow> = {
        status: next,
        decidedBy: principal.userId,
        decidedAt: now,
        decisionNote: note,
        updatedAt: now,
      };
      await r.updateCancellation(c.id, patch);
      await writeAudit(
        r,
        now,
        actor,
        'CANCELLATION_REQUEST_DECIDED',
        { type: 'booking', id: c.bookingId },
        { cancellationId: c.id, type: c.type, from: c.status, to: next, note },
      );
      await this.saga.queueEmail(r, c.bookingId, 'REQUEST_UPDATED');
      return { ...c, ...patch } as CancellationRequestRow;
    });
    staffActions.add(1, { action: 'request_decision', decision: input.decision });
    return presentAdminCancellation(row);
  }
}
