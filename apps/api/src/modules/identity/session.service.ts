import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { ProblemException } from '../../common/problem';
import { writeAudit } from '../audit/audit';
import { Repo, STORE, Store } from '../store/store';
import type { SessionRow } from '../store/store.types';
import { isStaff, Principal } from './principal';

export interface SessionView {
  id: string;
  current: boolean;
  mfa: boolean;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
}

const notFound = () =>
  new ProblemException(
    404,
    'SESSION_NOT_FOUND',
    'Oturum bulunamadı',
    'Oturum yok veya zaten kapalı.',
  );

const unknownCurrent = () =>
  new ProblemException(
    409,
    'SESSION_UNKNOWN',
    'Geçerli oturum belirlenemedi',
    'Bu işlem için yeniden giriş yapın.',
  );

/**
 * Oturum yönetimi (ASVS V3.3.4). Oturum = yenileme jetonu ailesi. Kapatma aileyi iptal eder; erişim jetonu
 * `sid` taşır ve personel uçları (StaffGuard) kapalı oturumun jetonunu hemen reddeder. Müşteri uçlarında
 * erişim jetonu en fazla 15 dk daha geçerli kalır (yenilenemez).
 */
@Injectable()
export class SessionService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async listOwn(principal: Principal): Promise<{ items: SessionView[] }> {
    const rows = await this.store.tx((r) =>
      r.listActiveSessions(principal.userId, this.clock.now()),
    );
    return { items: rows.map((s) => present(s, principal.sessionId)) };
  }

  async revokeOwn(principal: Principal, sessionId: string): Promise<void> {
    const now = this.clock.now();
    const ok = await this.store.tx(async (r) => {
      const active = await r.listActiveSessions(principal.userId, now);
      if (!active.some((s) => s.id === sessionId)) return false;
      await r.revokeRefreshFamily(sessionId, now);
      await writeAudit(
        r,
        now,
        actorOf(principal),
        'SESSION_REVOKED',
        { type: 'user', id: principal.userId },
        { sessionId, current: sessionId === principal.sessionId },
      );
      return true;
    });
    if (!ok) throw notFound();
  }

  async revokeOthers(principal: Principal): Promise<{ revoked: number }> {
    if (!principal.sessionId) throw unknownCurrent();
    const current = principal.sessionId;
    const now = this.clock.now();
    return this.store.tx(async (r) => {
      if (!(await r.isSessionActive(current, now))) throw unknownCurrent();
      const sessions = (await r.listActiveSessions(principal.userId, now)).filter(
        (s) => s.id !== current,
      );
      await r.revokeUserRefreshTokens(principal.userId, now, current);
      await writeAudit(
        r,
        now,
        actorOf(principal),
        'SESSIONS_REVOKED_OTHERS',
        { type: 'user', id: principal.userId },
        { revokedSessions: sessions.length },
      );
      return { revoked: sessions.length };
    });
  }

  // ------------------------------------------------------------ ADMIN: başka personelin oturumları

  async listForStaff(targetUserId: string): Promise<{ items: SessionView[] }> {
    const now = this.clock.now();
    const rows = await this.store.tx(async (r) => {
      await this.requireStaff(r, targetUserId);
      return r.listActiveSessions(targetUserId, now);
    });
    return { items: rows.map((s) => present(s, undefined)) };
  }

  /** ADMIN: personelin bir veya tüm oturumlarını gerekçeyle kapatır (audit: STAFF_SESSIONS_REVOKED). */
  async revokeForStaff(
    admin: Principal,
    targetUserId: string,
    input: { reason: string; sessionId?: string },
  ): Promise<{ revoked: number }> {
    const now = this.clock.now();
    return this.store.tx(async (r) => {
      await this.requireStaff(r, targetUserId);
      const active = await r.listActiveSessions(targetUserId, now);
      let revoked: number;
      if (input.sessionId) {
        if (!active.some((s) => s.id === input.sessionId)) throw notFound();
        await r.revokeRefreshFamily(input.sessionId, now);
        revoked = 1;
      } else {
        await r.revokeUserRefreshTokens(targetUserId, now);
        revoked = active.length;
      }
      await writeAudit(
        r,
        now,
        { type: 'STAFF', id: admin.userId },
        'STAFF_SESSIONS_REVOKED',
        { type: 'user', id: targetUserId },
        {
          reason: input.reason,
          revokedSessions: revoked,
          ...(input.sessionId ? { sessionId: input.sessionId } : {}),
        },
      );
      return { revoked };
    });
  }

  private async requireStaff(r: Repo, userId: string) {
    const user = await r.findUserById(userId);
    if (!user || !isStaff(user.roles)) {
      throw new ProblemException(404, 'STAFF_NOT_FOUND', 'Personel bulunamadı');
    }
    return user;
  }
}

function actorOf(p: Principal) {
  return { type: isStaff(p.roles) ? ('STAFF' as const) : ('USER' as const), id: p.userId };
}

function present(s: SessionRow, currentId: string | undefined): SessionView {
  return {
    id: s.id,
    current: s.id === currentId,
    mfa: s.mfa,
    createdAt: s.createdAt.toISOString(),
    lastActiveAt: s.lastActiveAt.toISOString(),
    expiresAt: s.expiresAt.toISOString(),
  };
}
