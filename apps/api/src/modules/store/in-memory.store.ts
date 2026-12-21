import {
  BookingPatch,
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
  BookingStatus,
  BookingTransitionRow,
  CancellationRequestRow,
  IdempotencyRow,
  MfaRecoveryCodeRow,
  NotificationRow,
  OutboxRow,
  Page,
  PaymentRow,
  PasswordResetTokenRow,
  PaymentSessionRow,
  RefreshTokenRow,
  SessionRow,
  RefundRow,
  UserRow,
  WebhookEventRow,
} from './store.types';

interface Tables {
  users: Map<string, UserRow>;
  refreshTokens: Map<string, RefreshTokenRow>;
  recoveryCodes: Map<string, MfaRecoveryCodeRow>;
  passwordResets: Map<string, PasswordResetTokenRow>;
  bookings: Map<string, BookingRow>;
  transitions: BookingTransitionRow[];
  audit: AuditEventRow[];
  sessions: Map<string, PaymentSessionRow>;
  payments: Map<string, PaymentRow>;
  refunds: Map<string, RefundRow>;
  cancellations: Map<string, CancellationRequestRow>;
  idempotency: Map<string, IdempotencyRow>;
  outbox: Map<string, OutboxRow>;
  webhooks: Map<string, WebhookEventRow>;
  notifications: NotificationRow[];
}

function empty(): Tables {
  return {
    users: new Map(),
    refreshTokens: new Map(),
    recoveryCodes: new Map(),
    passwordResets: new Map(),
    bookings: new Map(),
    transitions: [],
    audit: [],
    sessions: new Map(),
    payments: new Map(),
    refunds: new Map(),
    cancellations: new Map(),
    idempotency: new Map(),
    outbox: new Map(),
    webhooks: new Map(),
    notifications: [],
  };
}

const clone = <T>(v: T): T => structuredClone(v);

function page<T extends { id: string }>(
  rows: T[],
  cursor: string | null,
  limit: number,
  dateOf: (r: T) => Date = (r) => (r as unknown as { createdAt: Date }).createdAt,
): Page<T> {
  const sorted = [...rows].sort(
    (a, b) => dateOf(b).getTime() - dateOf(a).getTime() || (a.id < b.id ? 1 : -1),
  );
  const c = decodeCursor(cursor);
  const after = c
    ? sorted.filter(
        (r) =>
          dateOf(r).getTime() < c.createdAt.getTime() ||
          (dateOf(r).getTime() === c.createdAt.getTime() && r.id < c.id),
      )
    : sorted;
  const items = after.slice(0, limit).map(clone);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: after.length > limit && last ? encodeCursor(dateOf(last), last.id) : null,
  };
}

function matchesBooking(b: BookingRow, q: BookingSearch): boolean {
  return (
    (!q.statuses?.length || q.statuses.includes(b.status)) &&
    (!q.productType || b.productType === q.productType) &&
    (!q.id || b.id === q.id) &&
    (!q.userId || b.userId === q.userId) &&
    (!q.contactEmailHash ||
      (Array.isArray(q.contactEmailHash)
        ? q.contactEmailHash.includes(b.contactEmailHash ?? '')
        : b.contactEmailHash === q.contactEmailHash)) &&
    (!q.providerReference || b.providerReference === q.providerReference) &&
    (!q.createdFrom || b.createdAt >= q.createdFrom) &&
    (!q.createdTo || b.createdAt < q.createdTo)
  );
}

function matchesAudit(a: AuditEventRow, q: AuditQuery): boolean {
  return (
    (!q.entityType || a.entityType === q.entityType) &&
    (!q.entityId || a.entityId === q.entityId) &&
    (!q.actorId || a.actorId === q.actorId) &&
    (!q.action || a.action === q.action) &&
    (!q.from || a.at >= q.from) &&
    (!q.to || a.at < q.to)
  );
}

/**
 * Bellek içi depo (Docker'sız birim/e2e testleri). Transaction'lar tek kuyrukta sırayla çalışır;
 * hata fırlarsa transaction başındaki anlık görüntüye geri dönülür. İyimser kilit ve tekillik
 * kuralları Prisma deposuyla aynı davranır.
 */
export class InMemoryStore implements Store {
  private t: Tables = empty();
  private queue: Promise<unknown> = Promise.resolve();

  tx<T>(fn: (r: Repo) => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const snapshot = clone(this.t);
      const hooks: (() => void)[] = [];
      let result: T;
      try {
        result = clone(await fn(this.repo(hooks)));
      } catch (err) {
        this.t = snapshot;
        throw err;
      }
      for (const h of hooks) h();
      return result;
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  /** Testler için doğrudan okuma (transaction dışı). */
  get tables(): Readonly<Tables> {
    return this.t;
  }

  private repo(hooks: (() => void)[]): Repo {
    const t = () => this.t;
    return {
      afterCommit: (fn) => void hooks.push(fn),
      insertUser: async (u) => {
        if ([...t().users.values()].some((x) => x.email === u.email)) {
          throw new UniqueViolationError('user.email');
        }
        t().users.set(u.id, clone(u));
      },
      findUserById: async (id) => clone(t().users.get(id) ?? null),
      findUserByEmail: async (email) =>
        clone([...t().users.values()].find((u) => u.email === email) ?? null),
      insertRefreshToken: async (r) => void t().refreshTokens.set(r.id, clone(r)),
      findRefreshTokenByHash: async (hash) =>
        clone([...t().refreshTokens.values()].find((r) => r.tokenHash === hash) ?? null),
      markRefreshTokenUsed: async (id, at, replacedById) => {
        const r = t().refreshTokens.get(id);
        if (!r || r.usedAt || r.revokedAt) return false;
        r.usedAt = at;
        r.replacedById = replacedById;
        return true;
      },
      revokeRefreshFamily: async (familyId, at) => {
        let n = 0;
        for (const r of t().refreshTokens.values()) {
          if (r.familyId === familyId && !r.revokedAt) {
            r.revokedAt = at;
            n++;
          }
        }
        return n;
      },
      revokeUserRefreshTokens: async (userId, at, exceptFamilyId) => {
        let n = 0;
        for (const r of t().refreshTokens.values()) {
          if (r.userId === userId && !r.revokedAt && r.familyId !== exceptFamilyId) {
            r.revokedAt = at;
            n++;
          }
        }
        return n;
      },
      listActiveSessions: async (userId, now) => {
        const all = [...t().refreshTokens.values()].filter((r) => r.userId === userId);
        const active = all.filter((r) => !r.revokedAt && !r.usedAt && r.expiresAt > now);
        const sessions: SessionRow[] = active.map((a) => {
          const family = all.filter((r) => r.familyId === a.familyId);
          return {
            id: a.familyId,
            userId,
            createdAt: new Date(Math.min(...family.map((r) => r.createdAt.getTime()))),
            lastActiveAt: a.createdAt,
            expiresAt: a.expiresAt,
            mfa: a.mfa,
          };
        });
        return clone(sessions.sort((x, y) => y.lastActiveAt.getTime() - x.lastActiveAt.getTime()));
      },
      isSessionActive: async (familyId, now) =>
        [...t().refreshTokens.values()].some(
          (r) => r.familyId === familyId && !r.revokedAt && !r.usedAt && r.expiresAt > now,
        ),
      insertPasswordResetToken: async (row) => {
        if ([...t().passwordResets.values()].some((p) => p.tokenHash === row.tokenHash)) {
          throw new UniqueViolationError('password_reset_token.token_hash');
        }
        t().passwordResets.set(row.id, clone(row));
      },
      invalidatePasswordResets: async (userId, at) => {
        let n = 0;
        for (const p of t().passwordResets.values()) {
          if (p.userId === userId && !p.usedAt) {
            p.usedAt = at;
            n++;
          }
        }
        return n;
      },
      consumePasswordResetToken: async (tokenHash, now) => {
        const p = [...t().passwordResets.values()].find((x) => x.tokenHash === tokenHash);
        if (!p || p.usedAt || p.expiresAt <= now) return null;
        p.usedAt = now;
        return clone(p);
      },
      updateUser: async (id, patch) => {
        const u = t().users.get(id);
        if (u) t().users.set(id, { ...u, ...clone(patch) });
      },
      advanceMfaStep: async (userId, step) => {
        const u = t().users.get(userId);
        if (!u || (u.mfaLastStep !== null && u.mfaLastStep >= step)) return false;
        u.mfaLastStep = step;
        return true;
      },
      replaceRecoveryCodes: async (userId, rows) => {
        for (const [id, c] of t().recoveryCodes)
          if (c.userId === userId) t().recoveryCodes.delete(id);
        for (const r of rows) t().recoveryCodes.set(r.id, clone(r));
      },
      consumeRecoveryCode: async (userId, codeHash, at) => {
        for (const c of t().recoveryCodes.values()) {
          if (c.userId === userId && c.codeHash === codeHash && !c.usedAt) {
            c.usedAt = at;
            return true;
          }
        }
        return false;
      },
      countUnusedRecoveryCodes: async (userId) =>
        [...t().recoveryCodes.values()].filter((c) => c.userId === userId && !c.usedAt).length,

      insertBooking: async (b) => void t().bookings.set(b.id, clone(b)),
      findBooking: async (id) => clone(t().bookings.get(id) ?? null),
      updateBooking: async (id, expectedVersion, patch: BookingPatch) => {
        const b = t().bookings.get(id);
        if (!b || b.version !== expectedVersion) throw new OptimisticLockError('booking', id);
        const next: BookingRow = { ...b, ...clone(patch), version: b.version + 1 };
        if (!patch.updatedAt) next.updatedAt = new Date();
        t().bookings.set(id, next);
        return clone(next);
      },
      listBookingsByUser: async (userId, cursor, limit) =>
        page(
          [...t().bookings.values()].filter((b) => b.userId === userId),
          cursor,
          limit,
        ),
      listBookingsExpiring: async (statuses: BookingStatus[], before, limit) =>
        [...t().bookings.values()]
          .filter((b) => statuses.includes(b.status) && b.expiresAt && b.expiresAt <= before)
          .slice(0, limit)
          .map(clone),
      listBookingsForReindex: async (currentVersion, afterId, limit) =>
        [...t().bookings.values()]
          .filter(
            (b) => b.contactEmailHashVersion !== currentVersion && (!afterId || b.id > afterId),
          )
          .sort((a, b) => (a.id < b.id ? -1 : 1))
          .slice(0, limit)
          .map(clone),
      setContactEmailHash: async (id, hash, version) => {
        const b = t().bookings.get(id);
        if (b)
          t().bookings.set(id, { ...b, contactEmailHash: hash, contactEmailHashVersion: version });
      },
      searchBookings: async (q, cursor, limit) =>
        page(
          [...t().bookings.values()].filter((b) => matchesBooking(b, q)),
          cursor,
          limit,
        ),
      insertTransition: async (tr) => void t().transitions.push(clone(tr)),
      listTransitions: async (bookingId) =>
        t()
          .transitions.filter((x) => x.bookingId === bookingId)
          .map(clone),
      insertAudit: async (e) => void t().audit.push(clone(e)),
      listAudit: async (entityType, entityId) =>
        t()
          .audit.filter((a) => a.entityType === entityType && a.entityId === entityId)
          .map(clone),
      queryAudit: async (q, cursor, limit) =>
        page(
          t().audit.filter((a) => matchesAudit(a, q)),
          cursor,
          limit,
          (a) => a.at,
        ),

      insertPaymentSession: async (s) => void t().sessions.set(s.id, clone(s)),
      findPaymentSession: async (id) => clone(t().sessions.get(id) ?? null),
      updatePaymentSession: async (id, patch) => {
        const s = t().sessions.get(id);
        if (s) t().sessions.set(id, { ...s, ...clone(patch) });
      },
      listPaymentSessions: async (bookingId) =>
        [...t().sessions.values()].filter((s) => s.bookingId === bookingId).map(clone),
      insertPayment: async (p) => {
        if ([...t().payments.values()].some((x) => x.sessionId === p.sessionId)) {
          throw new UniqueViolationError('payment.sessionId');
        }
        t().payments.set(p.id, clone(p));
      },
      findPayment: async (id) => clone(t().payments.get(id) ?? null),
      findPaymentBySession: async (sessionId) =>
        clone([...t().payments.values()].find((p) => p.sessionId === sessionId) ?? null),
      listPayments: async (bookingId) =>
        [...t().payments.values()].filter((p) => p.bookingId === bookingId).map(clone),
      listPaymentsByBookings: async (ids) =>
        [...t().payments.values()].filter((p) => ids.includes(p.bookingId)).map(clone),
      updatePayment: async (id, patch) => {
        const p = t().payments.get(id);
        if (p)
          t().payments.set(id, { ...p, ...clone(patch), updatedAt: patch.updatedAt ?? new Date() });
      },
      insertRefund: async (r) => void t().refunds.set(r.id, clone(r)),
      findRefundByPsp: async (psp) =>
        clone([...t().refunds.values()].find((r) => r.pspReference === psp) ?? null),
      listRefunds: async (bookingId) =>
        [...t().refunds.values()].filter((r) => r.bookingId === bookingId).map(clone),
      listRefundsByBookings: async (ids) =>
        [...t().refunds.values()].filter((r) => ids.includes(r.bookingId)).map(clone),
      findRefund: async (id) => clone(t().refunds.get(id) ?? null),
      listRefundsByStatus: async (statuses, cursor, limit) =>
        page(
          [...t().refunds.values()].filter((r) => statuses.includes(r.status)),
          cursor,
          limit,
        ),
      updateRefund: async (id, patch) => {
        const r = t().refunds.get(id);
        if (r) t().refunds.set(id, { ...r, ...clone(patch) });
      },
      insertCancellation: async (c) => void t().cancellations.set(c.id, clone(c)),
      findCancellation: async (id) => clone(t().cancellations.get(id) ?? null),
      listCancellations: async (bookingId) =>
        [...t().cancellations.values()].filter((c) => c.bookingId === bookingId).map(clone),
      listCancellationsByStatus: async (statuses, type, cursor, limit) =>
        page(
          [...t().cancellations.values()].filter(
            (c) => statuses.includes(c.status) && (!type || c.type === type),
          ),
          cursor,
          limit,
        ),
      updateCancellation: async (id, patch) => {
        const c = t().cancellations.get(id);
        if (c) t().cancellations.set(id, { ...c, ...clone(patch) });
      },

      findIdempotency: async (scope, key) => clone(t().idempotency.get(`${scope}|${key}`) ?? null),
      tryInsertIdempotency: async (r) => {
        const k = `${r.scope}|${r.key}`;
        if (t().idempotency.has(k)) return false;
        t().idempotency.set(k, clone(r));
        return true;
      },
      updateIdempotency: async (id, patch) => {
        for (const [k, r] of t().idempotency) {
          if (r.id === id) t().idempotency.set(k, { ...r, ...clone(patch) });
        }
      },
      deleteIdempotency: async (id) => {
        for (const [k, r] of t().idempotency) if (r.id === id) t().idempotency.delete(k);
      },

      insertOutbox: async (e) => void t().outbox.set(e.id, clone(e)),
      findOutbox: async (id) => clone(t().outbox.get(id) ?? null),
      listDueOutbox: async (now, limit) =>
        [...t().outbox.values()]
          .filter((e) => e.status === 'PENDING' && e.nextAttemptAt <= now)
          .sort(
            (a, b) =>
              a.nextAttemptAt.getTime() - b.nextAttemptAt.getTime() ||
              a.createdAt.getTime() - b.createdAt.getTime(),
          )
          .slice(0, limit)
          .map(clone),
      updateOutboxIf: async (id, expected, patch) => {
        const e = t().outbox.get(id);
        if (!e || e.status !== expected) return false;
        t().outbox.set(id, { ...e, ...clone(patch), updatedAt: patch.updatedAt ?? new Date() });
        return true;
      },
      listOutbox: async (aggregateId) =>
        [...t().outbox.values()].filter((e) => e.aggregateId === aggregateId).map(clone),
      listDeadOutbox: async (limit) =>
        [...t().outbox.values()]
          .filter((e) => e.status === 'DEAD')
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .slice(0, limit)
          .map(clone),
      requeueStuckOutbox: async (olderThan, now) => {
        let n = 0;
        for (const e of t().outbox.values()) {
          if (e.status === 'PROCESSING' && e.updatedAt <= olderThan) {
            e.status = 'PENDING';
            e.updatedAt = now;
            n++;
          }
        }
        return n;
      },

      tryInsertWebhookEvent: async (e) => {
        const k = `${e.provider}|${e.eventId}`;
        if (t().webhooks.has(k)) return false;
        t().webhooks.set(k, clone(e));
        return true;
      },
      updateWebhookEvent: async (id, patch) => {
        for (const [k, w] of t().webhooks) if (w.id === id) t().webhooks.set(k, { ...w, ...patch });
      },
      insertNotification: async (n) => void t().notifications.push(clone(n)),
      listNotificationsByUser: async (userId, cursor, limit) =>
        page(
          t().notifications.filter((n) => n.userId === userId),
          cursor,
          limit,
        ),
      listNotificationsByBooking: async (bookingId) =>
        t()
          .notifications.filter((n) => n.bookingId === bookingId)
          .map(clone),
    };
  }
}
