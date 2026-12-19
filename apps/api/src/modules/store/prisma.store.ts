import type { Prisma } from '../../generated/prisma/client';
import type { PrismaService } from '../catalog/prisma.service';
import {
  decodeCursor,
  encodeCursor,
  OptimisticLockError,
  Repo,
  Store,
  UniqueViolationError,
} from './store';
import type {
  AuditEventRow,
  BookingRow,
  BookingTransitionRow,
  IdempotencyRow,
  NotificationRow,
  OutboxRow,
  Page,
  PaymentRow,
  PaymentSessionRow,
  RefundRow,
  UserRow,
  CancellationRequestRow,
} from './store.types';

type Tx = Prisma.TransactionClient;
type Json = Prisma.InputJsonValue;

function pageOf<T extends { createdAt: Date; id: string }>(rows: T[], limit: number): Page<T> {
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: rows.length > limit && last ? encodeCursor(last.createdAt, last.id) : null,
  };
}

function cursorWhere(cursor: string | null) {
  const c = decodeCursor(cursor);
  if (!c) return {};
  return {
    OR: [{ createdAt: { lt: c.createdAt } }, { createdAt: c.createdAt, id: { lt: c.id } }],
  };
}

const ORDER = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

function isUniqueViolation(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === 'P2002';
}

/** PostgreSQL deposu (Prisma etkileşimli transaction, READ COMMITTED + iyimser kilit). */
export class PrismaStore implements Store {
  constructor(private readonly db: PrismaService) {}

  tx<T>(fn: (r: Repo) => Promise<T>): Promise<T> {
    return this.db.$transaction((tx) => fn(repo(tx)), { timeout: 15_000, maxWait: 5_000 });
  }
}

function repo(tx: Tx): Repo {
  return {
    insertUser: async (u) => {
      try {
        await tx.user.create({ data: u });
      } catch (err) {
        if (isUniqueViolation(err)) throw new UniqueViolationError('user.email');
        throw err;
      }
    },
    findUserById: async (id) => (await tx.user.findUnique({ where: { id } })) as UserRow | null,
    findUserByEmail: async (email) =>
      (await tx.user.findUnique({ where: { email } })) as UserRow | null,
    insertRefreshToken: async (t) => void (await tx.refreshToken.create({ data: t })),
    findRefreshTokenByHash: async (tokenHash) =>
      tx.refreshToken.findUnique({ where: { tokenHash } }),
    markRefreshTokenUsed: async (id, at, replacedById) => {
      const r = await tx.refreshToken.updateMany({
        where: { id, usedAt: null, revokedAt: null },
        data: { usedAt: at, replacedById },
      });
      return r.count === 1;
    },
    revokeRefreshFamily: async (familyId, at) =>
      (
        await tx.refreshToken.updateMany({
          where: { familyId, revokedAt: null },
          data: { revokedAt: at },
        })
      ).count,

    insertBooking: async (b) => void (await tx.booking.create({ data: b })),
    findBooking: async (id) =>
      (await tx.booking.findUnique({ where: { id } })) as BookingRow | null,
    updateBooking: async (id, expectedVersion, patch) => {
      const r = await tx.booking.updateMany({
        where: { id, version: expectedVersion },
        data: { ...patch, updatedAt: patch.updatedAt ?? new Date(), version: { increment: 1 } },
      });
      if (r.count !== 1) throw new OptimisticLockError('booking', id);
      return (await tx.booking.findUniqueOrThrow({ where: { id } })) as BookingRow;
    },
    listBookingsByUser: async (userId, cursor, limit) =>
      pageOf(
        (await tx.booking.findMany({
          where: { userId, ...cursorWhere(cursor) },
          orderBy: ORDER,
          take: limit + 1,
        })) as BookingRow[],
        limit,
      ),
    listBookingsExpiring: async (statuses, before, limit) =>
      (await tx.booking.findMany({
        where: { status: { in: statuses }, expiresAt: { lte: before } },
        orderBy: { expiresAt: 'asc' },
        take: limit,
      })) as BookingRow[],
    insertTransition: async (t) => void (await tx.bookingTransition.create({ data: t })),
    listTransitions: async (bookingId) =>
      (await tx.bookingTransition.findMany({
        where: { bookingId },
        orderBy: [{ at: 'asc' }, { id: 'asc' }],
      })) as BookingTransitionRow[],
    insertAudit: async (e) =>
      void (await tx.auditEvent.create({ data: { ...e, data: (e.data ?? undefined) as Json } })),
    listAudit: async (entityType, entityId) =>
      (await tx.auditEvent.findMany({
        where: { entityType, entityId },
        orderBy: { at: 'asc' },
      })) as AuditEventRow[],

    insertPaymentSession: async (s) => void (await tx.paymentSession.create({ data: s })),
    findPaymentSession: async (id) =>
      (await tx.paymentSession.findUnique({ where: { id } })) as PaymentSessionRow | null,
    updatePaymentSession: async (id, patch) =>
      void (await tx.paymentSession.update({ where: { id }, data: patch })),
    listPaymentSessions: async (bookingId) =>
      (await tx.paymentSession.findMany({
        where: { bookingId },
        orderBy: { createdAt: 'asc' },
      })) as PaymentSessionRow[],
    insertPayment: async (p) => {
      try {
        await tx.payment.create({ data: p });
      } catch (err) {
        if (isUniqueViolation(err)) throw new UniqueViolationError('payment.sessionId');
        throw err;
      }
    },
    findPayment: async (id) =>
      (await tx.payment.findUnique({ where: { id } })) as PaymentRow | null,
    findPaymentBySession: async (sessionId) =>
      (await tx.payment.findUnique({ where: { sessionId } })) as PaymentRow | null,
    listPayments: async (bookingId) =>
      (await tx.payment.findMany({
        where: { bookingId },
        orderBy: { createdAt: 'asc' },
      })) as PaymentRow[],
    updatePayment: async (id, patch) =>
      void (await tx.payment.update({
        where: { id },
        data: { ...patch, updatedAt: patch.updatedAt ?? new Date() },
      })),
    insertRefund: async (r) => void (await tx.refund.create({ data: r })),
    findRefundByPsp: async (pspReference) =>
      (await tx.refund.findUnique({ where: { pspReference } })) as RefundRow | null,
    listRefunds: async (bookingId) =>
      (await tx.refund.findMany({
        where: { bookingId },
        orderBy: { createdAt: 'asc' },
      })) as RefundRow[],
    updateRefund: async (id, patch) =>
      void (await tx.refund.update({ where: { id }, data: patch })),
    insertCancellation: async (c) => void (await tx.cancellationRequest.create({ data: c })),
    findCancellation: async (id) =>
      (await tx.cancellationRequest.findUnique({ where: { id } })) as CancellationRequestRow | null,
    listCancellations: async (bookingId) =>
      (await tx.cancellationRequest.findMany({
        where: { bookingId },
        orderBy: { createdAt: 'asc' },
      })) as CancellationRequestRow[],
    updateCancellation: async (id, patch) =>
      void (await tx.cancellationRequest.update({ where: { id }, data: patch })),

    findIdempotency: async (scope, key) =>
      (await tx.idempotencyRecord.findUnique({
        where: { scope_key: { scope, key } },
      })) as IdempotencyRow | null,
    tryInsertIdempotency: async (r) =>
      (await tx.idempotencyRecord.createMany({ data: [r], skipDuplicates: true })).count === 1,
    updateIdempotency: async (id, patch) =>
      void (await tx.idempotencyRecord.update({ where: { id }, data: patch })),
    deleteIdempotency: async (id) =>
      void (await tx.idempotencyRecord.deleteMany({ where: { id } })),

    insertOutbox: async (e) =>
      void (await tx.outboxEvent.create({ data: { ...e, payload: e.payload as Json } })),
    findOutbox: async (id) =>
      (await tx.outboxEvent.findUnique({ where: { id } })) as OutboxRow | null,
    listDueOutbox: async (now, limit) =>
      (await tx.outboxEvent.findMany({
        where: { status: 'PENDING', nextAttemptAt: { lte: now } },
        orderBy: [{ nextAttemptAt: 'asc' }, { createdAt: 'asc' }],
        take: limit,
      })) as OutboxRow[],
    updateOutboxIf: async (id, expected, patch) =>
      (
        await tx.outboxEvent.updateMany({
          where: { id, status: expected },
          data: {
            ...patch,
            payload: patch.payload as Json | undefined,
            updatedAt: patch.updatedAt ?? new Date(),
          },
        })
      ).count === 1,
    listOutbox: async (aggregateId) =>
      (await tx.outboxEvent.findMany({
        where: { aggregateId },
        orderBy: { createdAt: 'asc' },
      })) as OutboxRow[],
    requeueStuckOutbox: async (olderThan, now) =>
      (
        await tx.outboxEvent.updateMany({
          where: { status: 'PROCESSING', updatedAt: { lte: olderThan } },
          data: { status: 'PENDING', updatedAt: now },
        })
      ).count,

    tryInsertWebhookEvent: async (e) =>
      (await tx.webhookEvent.createMany({ data: [e], skipDuplicates: true })).count === 1,
    updateWebhookEvent: async (id, patch) =>
      void (await tx.webhookEvent.update({ where: { id }, data: patch })),
    insertNotification: async (n) => void (await tx.notification.create({ data: n })),
    listNotificationsByUser: async (userId, cursor, limit) =>
      pageOf(
        (await tx.notification.findMany({
          where: { userId, ...cursorWhere(cursor) },
          orderBy: ORDER,
          take: limit + 1,
        })) as NotificationRow[],
        limit,
      ),
    listNotificationsByBooking: async (bookingId) =>
      (await tx.notification.findMany({
        where: { bookingId },
        orderBy: { createdAt: 'asc' },
      })) as NotificationRow[],
  };
}
