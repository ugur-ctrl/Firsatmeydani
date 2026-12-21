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
  AuditQuery,
  BookingRow,
  BookingSearch,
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

function bookingWhere(q: BookingSearch): Prisma.BookingWhereInput {
  const createdAt =
    q.createdFrom || q.createdTo
      ? {
          ...(q.createdFrom ? { gte: q.createdFrom } : {}),
          ...(q.createdTo ? { lt: q.createdTo } : {}),
        }
      : undefined;
  return {
    ...(q.statuses?.length ? { status: { in: q.statuses } } : {}),
    ...(q.productType ? { productType: q.productType } : {}),
    ...(q.id ? { id: q.id } : {}),
    ...(q.userId ? { userId: q.userId } : {}),
    ...(q.contactEmailHash
      ? {
          contactEmailHash: Array.isArray(q.contactEmailHash)
            ? { in: q.contactEmailHash }
            : q.contactEmailHash,
        }
      : {}),
    ...(q.providerReference ? { providerReference: q.providerReference } : {}),
    ...(createdAt ? { createdAt } : {}),
  };
}

function auditWhere(q: AuditQuery, cursor: string | null): Prisma.AuditEventWhereInput {
  const c = decodeCursor(cursor);
  const at =
    q.from || q.to
      ? { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lt: q.to } : {}) }
      : undefined;
  return {
    ...(q.entityType ? { entityType: q.entityType } : {}),
    ...(q.entityId ? { entityId: q.entityId } : {}),
    ...(q.actorId ? { actorId: q.actorId } : {}),
    ...(q.action ? { action: q.action } : {}),
    ...(at ? { at } : {}),
    ...(c ? { OR: [{ at: { lt: c.createdAt } }, { at: c.createdAt, id: { lt: c.id } }] } : {}),
  };
}

const ORDER = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

function isUniqueViolation(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === 'P2002';
}

/** PostgreSQL deposu (Prisma etkileşimli transaction, READ COMMITTED + iyimser kilit). */
export class PrismaStore implements Store {
  constructor(private readonly db: PrismaService) {}

  async tx<T>(fn: (r: Repo) => Promise<T>): Promise<T> {
    const hooks: (() => void)[] = [];
    const result = await this.db.$transaction((tx) => fn(repo(tx, hooks)), {
      timeout: 15_000,
      maxWait: 5_000,
    });
    for (const h of hooks) h();
    return result;
  }
}

function repo(tx: Tx, hooks: (() => void)[]): Repo {
  return {
    afterCommit: (fn) => void hooks.push(fn),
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
    revokeUserRefreshTokens: async (userId, at, exceptFamilyId) =>
      (
        await tx.refreshToken.updateMany({
          where: {
            userId,
            revokedAt: null,
            ...(exceptFamilyId ? { familyId: { not: exceptFamilyId } } : {}),
          },
          data: { revokedAt: at },
        })
      ).count,
    listActiveSessions: async (userId, now) => {
      const active = await tx.refreshToken.findMany({
        where: { userId, revokedAt: null, usedAt: null, expiresAt: { gt: now } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
      if (!active.length) return [];
      const starts = await tx.refreshToken.groupBy({
        by: ['familyId'],
        where: { familyId: { in: active.map((a) => a.familyId) } },
        _min: { createdAt: true },
      });
      const startOf = new Map(starts.map((s) => [s.familyId, s._min.createdAt]));
      return active.map((a) => ({
        id: a.familyId,
        userId,
        createdAt: startOf.get(a.familyId) ?? a.createdAt,
        lastActiveAt: a.createdAt,
        expiresAt: a.expiresAt,
        mfa: a.mfa,
      }));
    },
    isSessionActive: async (familyId, now) =>
      (await tx.refreshToken.count({
        where: { familyId, revokedAt: null, usedAt: null, expiresAt: { gt: now } },
      })) > 0,
    insertPasswordResetToken: async (row) => {
      try {
        await tx.passwordResetToken.create({ data: row });
      } catch (err) {
        if (isUniqueViolation(err))
          throw new UniqueViolationError('password_reset_token.token_hash');
        throw err;
      }
    },
    invalidatePasswordResets: async (userId, at) =>
      (
        await tx.passwordResetToken.updateMany({
          where: { userId, usedAt: null },
          data: { usedAt: at },
        })
      ).count,
    consumePasswordResetToken: async (tokenHash, now) => {
      const r = await tx.passwordResetToken.updateMany({
        where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (r.count !== 1) return null;
      return tx.passwordResetToken.findUnique({ where: { tokenHash } });
    },
    updateUser: async (id, patch) => void (await tx.user.update({ where: { id }, data: patch })),
    advanceMfaStep: async (userId, step) =>
      (
        await tx.user.updateMany({
          where: { id: userId, OR: [{ mfaLastStep: null }, { mfaLastStep: { lt: step } }] },
          data: { mfaLastStep: step },
        })
      ).count === 1,
    replaceRecoveryCodes: async (userId, rows) => {
      await tx.mfaRecoveryCode.deleteMany({ where: { userId } });
      if (rows.length) await tx.mfaRecoveryCode.createMany({ data: rows });
    },
    consumeRecoveryCode: async (userId, codeHash, at) =>
      (
        await tx.mfaRecoveryCode.updateMany({
          where: { userId, codeHash, usedAt: null },
          data: { usedAt: at },
        })
      ).count === 1,
    countUnusedRecoveryCodes: async (userId) =>
      tx.mfaRecoveryCode.count({ where: { userId, usedAt: null } }),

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
    listBookingsForReindex: async (currentVersion, afterId, limit) =>
      (await tx.booking.findMany({
        where: {
          OR: [
            { contactEmailHashVersion: null },
            { contactEmailHashVersion: { not: currentVersion } },
          ],
          ...(afterId ? { id: { gt: afterId } } : {}),
        },
        orderBy: { id: 'asc' },
        take: limit,
      })) as BookingRow[],
    setContactEmailHash: async (id, hash, version) =>
      void (await tx.booking.updateMany({
        where: { id },
        data: { contactEmailHash: hash, contactEmailHashVersion: version },
      })),
    searchBookings: async (q, cursor, limit) =>
      pageOf(
        (await tx.booking.findMany({
          where: { AND: [bookingWhere(q), cursorWhere(cursor)] },
          orderBy: ORDER,
          take: limit + 1,
        })) as BookingRow[],
        limit,
      ),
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
    queryAudit: async (q, cursor, limit) => {
      const rows = (await tx.auditEvent.findMany({
        where: auditWhere(q, cursor),
        orderBy: [{ at: 'desc' }, { id: 'desc' }],
        take: limit + 1,
      })) as AuditEventRow[];
      const items = rows.slice(0, limit);
      const last = items[items.length - 1];
      return {
        items,
        nextCursor: rows.length > limit && last ? encodeCursor(last.at, last.id) : null,
      };
    },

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
    listPaymentsByBookings: async (ids) =>
      (await tx.payment.findMany({
        where: { bookingId: { in: ids } },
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
    listRefundsByBookings: async (ids) =>
      (await tx.refund.findMany({
        where: { bookingId: { in: ids } },
        orderBy: { createdAt: 'asc' },
      })) as RefundRow[],
    findRefund: async (id) => (await tx.refund.findUnique({ where: { id } })) as RefundRow | null,
    listRefundsByStatus: async (statuses, cursor, limit) =>
      pageOf(
        (await tx.refund.findMany({
          where: { status: { in: statuses }, ...cursorWhere(cursor) },
          orderBy: ORDER,
          take: limit + 1,
        })) as RefundRow[],
        limit,
      ),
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
    listCancellationsByStatus: async (statuses, type, cursor, limit) =>
      pageOf(
        (await tx.cancellationRequest.findMany({
          where: { status: { in: statuses }, ...(type ? { type } : {}), ...cursorWhere(cursor) },
          orderBy: ORDER,
          take: limit + 1,
        })) as CancellationRequestRow[],
        limit,
      ),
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
    listDeadOutbox: async (limit) =>
      (await tx.outboxEvent.findMany({
        where: { status: 'DEAD' },
        orderBy: { updatedAt: 'desc' },
        take: limit,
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
