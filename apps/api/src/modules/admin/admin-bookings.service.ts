import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { maskEmail } from '../../common/security/mask';
import { PII_CIPHER, PiiCipher } from '../../common/security/pii-cipher';
import { writeAudit } from '../audit/audit';
import type { BookingPii } from '../booking/booking.pii';
import { bookingNotFound } from '../booking/booking.errors';
import { presentBooking } from '../booking/booking.presenter';
import { canTransition, TRANSITIONS } from '../booking/state-machine';
import type { Principal } from '../identity/principal';
import { STORE, Store } from '../store/store';
import type { BookingRow, BookingSearch } from '../store/store.types';
import {
  piiAccessFor,
  presentAdminBooking,
  presentAdminCancellation,
  presentAdminNotification,
  presentAudit,
  presentOutbox,
  presentPayment,
  presentPii,
  presentRefund,
} from './admin.presenter';
import type { AdminBookingQuery } from './admin.schemas';
import { staffActor } from './staff-actor';

const BOOKING_ID = /^bk_[0-9A-Za-z]{10,40}$/;

/** Rezervasyon arama, detay (role göre PII) ve manuel inceleme kuyruğu. */
@Injectable()
export class AdminBookingsService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(PII_CIPHER) private readonly pii: PiiCipher,
  ) {}

  /** `q`: `bk_…` → işlem no; `@` içeriyorsa iletişim e-postası (kör indeks); aksi halde PNR/voucher. */
  toSearch(q: AdminBookingQuery): BookingSearch {
    const search: BookingSearch = {
      ...(q.status?.length ? { statuses: q.status } : {}),
      ...(q.productType ? { productType: q.productType } : {}),
      ...(q.createdFrom ? { createdFrom: new Date(q.createdFrom) } : {}),
      ...(q.createdTo ? { createdTo: new Date(q.createdTo) } : {}),
    };
    if (q.q) {
      if (BOOKING_ID.test(q.q)) search.id = q.q;
      else if (q.q.includes('@')) search.contactEmailHash = this.pii.blindIndexes(q.q);
      else search.providerReference = q.q.toUpperCase();
    }
    return search;
  }

  async search(q: AdminBookingQuery) {
    const page = await this.store.tx((r) =>
      r.searchBookings(this.toSearch(q), q.cursor ?? null, q.limit),
    );
    return {
      items: page.items.map((b) => presentAdminBooking(b, this.maskedContact(b))),
      nextCursor: page.nextCursor,
    };
  }

  /**
   * Detay: rezervasyon + ödemeler, iadeler, talepler, outbox, bildirimler ve rezervasyonun audit izi.
   * Açık PII görüntülemesi ayrıca `PII_VIEWED` olarak denetlenir.
   */
  async detail(principal: Principal, id: string) {
    if (!BOOKING_ID.test(id)) throw bookingNotFound();
    const access = piiAccessFor(principal.roles);
    const now = this.clock.now();
    return this.store.tx(async (r) => {
      const b = await r.findBooking(id);
      if (!b) throw bookingNotFound();
      const transitions = await r.listTransitions(id);
      const payments = await r.listPayments(id);
      const refunds = await r.listRefunds(id);
      const cancellations = await r.listCancellations(id);
      const outbox = await r.listOutbox(id);
      const notifications = await r.listNotificationsByBooking(id);
      const audit = await r.listAudit('booking', id);
      if (access === 'FULL') {
        await writeAudit(r, now, staffActor(principal), 'PII_VIEWED', { type: 'booking', id });
      }
      const pii = this.pii.decryptJson<BookingPii>(b.piiCipher, `booking:${b.id}`);
      return {
        booking: presentAdminBooking(b, maskEmail(pii.contact.email)),
        view: presentBooking(b, transitions),
        pii: presentPii(pii, access),
        transitions: transitions.map((t) => ({
          from: t.fromStatus,
          to: t.toStatus,
          actor: t.actor,
          reason: t.reason,
          at: t.at.toISOString(),
        })),
        allowedResolutions: this.resolutions(b),
        payments: payments.map(presentPayment),
        refunds: refunds.map(presentRefund),
        cancellations: cancellations.map(presentAdminCancellation),
        outbox: outbox.map(presentOutbox),
        notifications: notifications.map(presentAdminNotification),
        audit: audit.map(presentAudit),
      };
    });
  }

  /** REQUIRES_MANUAL_REVIEW rezervasyonları (neden ile) ve dead-letter outbox olayları. */
  async manualReview(cursor: string | null, limit: number) {
    return this.store.tx(async (r) => {
      const page = await r.searchBookings({ statuses: ['REQUIRES_MANUAL_REVIEW'] }, cursor, limit);
      const items = [];
      for (const b of page.items) {
        const audit = await r.listAudit('booking', b.id);
        const entered = [...audit]
          .reverse()
          .find(
            (a) =>
              a.action === 'BOOKING_STATUS_CHANGED' &&
              (a.data as { to?: string } | null)?.to === 'REQUIRES_MANUAL_REVIEW',
          );
        const reason = (entered?.data as { reason?: string } | null)?.reason ?? null;
        items.push({
          booking: presentAdminBooking(b, this.maskedContact(b)),
          reason,
          since: entered ? entered.at.toISOString() : b.updatedAt.toISOString(),
          allowedResolutions: this.resolutions(b),
        });
      }
      const dead = await r.listDeadOutbox(50);
      return {
        items,
        nextCursor: page.nextCursor,
        deadLetters: dead.map((e) => ({ ...presentOutbox(e), aggregateId: e.aggregateId })),
      };
    });
  }

  private resolutions(b: BookingRow): string[] {
    if (b.status !== 'REQUIRES_MANUAL_REVIEW') return [];
    return TRANSITIONS[b.status]
      .filter((e) => canTransition(b.status, e.to, { type: 'STAFF', id: 'staff' }))
      .map((e) => e.to);
  }

  private maskedContact(b: BookingRow): string {
    try {
      const pii = this.pii.decryptJson<BookingPii>(b.piiCipher, `booking:${b.id}`);
      return maskEmail(pii.contact.email);
    } catch {
      return '***';
    }
  }
}
