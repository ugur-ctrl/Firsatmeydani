import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { newId } from '../../common/ids';
import { ENV, Env } from '../../config/env';
import type { UserRole } from '../store/store.types';
import { signJwt, verifyJwt } from './jwt';
import type { Principal } from './principal';

export const ACCESS_TOKEN_TTL_SEC = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ISSUER = 'firsatmeydani-api';
const AUDIENCE = 'firsatmeydani-app';
const ROLES: ReadonlySet<string> = new Set([
  'CUSTOMER',
  'SUPPORT',
  'OPERATIONS',
  'FINANCE',
  'ADMIN',
]);

/** HS256 erişim jetonu (15 dk). Sır `JWT_SECRET` (üretimde zayıf/varsayılan değer reddedilir). */
@Injectable()
export class TokenService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  issueAccess(userId: string, roles: UserRole[], mfa = false, sessionId?: string): Promise<string> {
    const iat = Math.floor(this.clock.now().getTime() / 1000);
    return Promise.resolve(
      signJwt(this.env.JWT_SECRET, {
        sub: userId,
        iss: ISSUER,
        aud: AUDIENCE,
        iat,
        exp: iat + ACCESS_TOKEN_TTL_SEC,
        jti: newId('jt', 16),
        roles,
        // RFC 8176 kimlik doğrulama yöntemleri: parola, (varsa) tek kullanımlık kod.
        amr: mfa ? ['pwd', 'otp'] : ['pwd'],
        // Oturum (yenileme jetonu ailesi) kimliği: kapatılan oturumun erişim jetonu personel uçlarında hemen reddedilir.
        ...(sessionId ? { sid: sessionId } : {}),
      }),
    );
  }

  /** Geçerliyse kimliği döner; aksi halde null. */
  verifyAccess(token: string): Promise<Principal | null> {
    const claims = verifyJwt(this.env.JWT_SECRET, token, {
      iss: ISSUER,
      aud: AUDIENCE,
      nowSec: Math.floor(this.clock.now().getTime() / 1000),
    });
    if (!claims) return Promise.resolve(null);
    const roles = Array.isArray(claims.roles)
      ? (claims.roles.filter((r) => typeof r === 'string' && ROLES.has(r)) as UserRole[])
      : [];
    const mfa = Array.isArray(claims.amr) && claims.amr.includes('otp');
    const sid = typeof claims.sid === 'string' ? claims.sid : undefined;
    return Promise.resolve({ userId: claims.sub, roles, mfa, ...(sid ? { sessionId: sid } : {}) });
  }
}
