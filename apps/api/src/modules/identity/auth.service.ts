import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { ENV, Env } from '../../config/env';
import { newId, opaqueToken } from '../../common/ids';
import { ProblemException } from '../../common/problem';
import { sha256Hex } from '../../common/security/digest';
import { PII_CIPHER, PiiCipher } from '../../common/security/pii-cipher';
import { writeAudit } from '../audit/audit';
import { Repo, STORE, Store, UniqueViolationError } from '../store/store';
import type { UserRow } from '../store/store.types';
import type { LoginInput, RegisterInput } from './auth.schemas';
import { hashPassword, verifyAgainstDummy, verifyPassword } from './password';
import { isStaff } from './principal';
import { ACCESS_TOKEN_TTL_SEC, REFRESH_TOKEN_TTL_MS, TokenService } from './token.service';

export interface UserView {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  roles: UserRow['roles'];
  mfaEnabled: boolean;
  createdAt: string;
}

/**
 * Oturumun MFA durumu. Müşteri: NOT_REQUIRED. Personel: kurulum yoksa SETUP_REQUIRED, kurulu ama bu
 * oturum doğrulanmamışsa VERIFICATION_REQUIRED, doğrulanmışsa VERIFIED (yalnız bu durumda /admin uçları açılır).
 */
export type MfaStatus = 'NOT_REQUIRED' | 'SETUP_REQUIRED' | 'VERIFICATION_REQUIRED' | 'VERIFIED';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  mfaStatus: MfaStatus;
  user: UserView;
}

interface UserPii {
  fullName: string;
  phone?: string;
}

const invalidCredentials = () =>
  new ProblemException(
    401,
    'INVALID_CREDENTIALS',
    'Giriş başarısız',
    'E-posta veya parola hatalı.',
  );

const invalidRefresh = (code = 'INVALID_REFRESH_TOKEN') =>
  new ProblemException(
    401,
    code,
    'Oturum yenilenemedi',
    'Oturumunuzun süresi dolmuş veya geçersiz; lütfen yeniden giriş yapın.',
  );

@Injectable()
export class AuthService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(PII_CIPHER) private readonly pii: PiiCipher,
    @Inject(ENV) private readonly env: Env,
    private readonly tokens: TokenService,
  ) {}

  async register(input: RegisterInput): Promise<AuthTokens> {
    const now = this.clock.now();
    const id = newId('usr');
    const pii: UserPii = {
      fullName: input.fullName,
      ...(input.phone ? { phone: input.phone } : {}),
    };
    const user: UserRow = {
      id,
      email: input.email.trim().toLowerCase(),
      passwordHash: await hashPassword(input.password),
      piiCipher: this.pii.encryptJson(pii, `user:${id}`),
      piiKeyVersion: this.pii.currentVersion,
      roles: ['CUSTOMER'],
      marketingConsent: input.marketingConsent,
      kvkkConsentAt: now,
      createdAt: now,
      updatedAt: now,
      mfaSecretCipher: null,
      mfaPendingCipher: null,
      mfaEnabledAt: null,
      mfaLastStep: null,
      disabledAt: null,
    };
    try {
      return await this.store.tx(async (r) => {
        await r.insertUser(user);
        await writeAudit(r, now, { type: 'USER', id }, 'USER_REGISTERED', { type: 'user', id });
        return this.issue(r, user);
      });
    } catch (err) {
      if (err instanceof UniqueViolationError) {
        throw new ProblemException(
          409,
          'EMAIL_ALREADY_REGISTERED',
          'Bu e-posta ile kayıtlı bir hesap var',
          'Giriş yapmayı veya parolanızı sıfırlamayı deneyin.',
        );
      }
      throw err;
    }
  }

  async login(input: LoginInput): Promise<AuthTokens> {
    const email = input.email.trim().toLowerCase();
    const user = await this.store.tx((r) => r.findUserByEmail(email));
    const ok = user
      ? await verifyPassword(user.passwordHash, input.password)
      : await verifyAgainstDummy(input.password);
    const now = this.clock.now();
    if (!user || !ok || user.disabledAt) {
      if (user) {
        await this.store.tx((r) =>
          writeAudit(r, now, { type: 'USER', id: user.id }, 'LOGIN_FAILED', {
            type: 'user',
            id: user.id,
          }),
        );
      }
      throw invalidCredentials();
    }
    return this.store.tx(async (r) => {
      await writeAudit(r, now, { type: 'USER', id: user.id }, 'LOGIN_SUCCEEDED', {
        type: 'user',
        id: user.id,
      });
      return this.issue(r, user);
    });
  }

  /**
   * Refresh token rotasyonu. Kullanılmış veya iptal edilmiş bir jeton tekrar gelirse (çalınmış olabilir)
   * tüm jeton ailesi iptal edilir ve kullanıcı yeniden giriş yapmak zorunda kalır.
   */
  async refresh(refreshToken: string): Promise<AuthTokens> {
    const hash = sha256Hex(refreshToken);
    const now = this.clock.now();
    const outcome = await this.store
      .tx(async (r) => {
        const row = await r.findRefreshTokenByHash(hash);
        if (!row) return { kind: 'invalid' as const };
        if (row.usedAt || row.revokedAt) {
          await r.revokeRefreshFamily(row.familyId, now);
          await writeAudit(
            r,
            now,
            { type: 'USER', id: row.userId },
            'REFRESH_TOKEN_REUSE_DETECTED',
            {
              type: 'user',
              id: row.userId,
            },
            { familyId: row.familyId },
          );
          return { kind: 'reused' as const };
        }
        if (row.expiresAt <= now) return { kind: 'invalid' as const };
        const user = await r.findUserById(row.userId);
        if (!user || user.disabledAt) return { kind: 'invalid' as const };
        // MFA'lı aile, kullanıcının MFA'sı hâlâ etkinse MFA'lı kalır.
        const mfa = row.mfa && !!user.mfaEnabledAt;
        const tokens = await this.issue(
          r,
          user,
          row.familyId,
          async (newTokenId) => {
            if (!(await r.markRefreshTokenUsed(row.id, now, newTokenId))) {
              // Eşzamanlı ikinci kullanım: yeniden kullanım gibi ele al.
              throw new ReuseRace(row.familyId, row.userId);
            }
          },
          mfa,
        );
        return { kind: 'ok' as const, tokens };
      })
      .catch(async (err) => {
        if (err instanceof ReuseRace) {
          await this.store.tx((r) => r.revokeRefreshFamily(err.familyId, now));
          return { kind: 'reused' as const };
        }
        throw err;
      });
    if (outcome.kind === 'ok') return outcome.tokens;
    throw invalidRefresh(
      outcome.kind === 'reused' ? 'REFRESH_TOKEN_REUSED' : 'INVALID_REFRESH_TOKEN',
    );
  }

  async logout(userId: string, refreshToken: string): Promise<void> {
    const now = this.clock.now();
    await this.store.tx(async (r) => {
      const row = await r.findRefreshTokenByHash(sha256Hex(refreshToken));
      if (!row || row.userId !== userId) return;
      await r.revokeRefreshFamily(row.familyId, now);
      await writeAudit(r, now, { type: 'USER', id: userId }, 'LOGOUT', {
        type: 'user',
        id: userId,
      });
    });
  }

  async me(userId: string): Promise<UserView> {
    const user = await this.store.tx((r) => r.findUserById(userId));
    if (!user || user.disabledAt) {
      throw new ProblemException(
        401,
        'UNAUTHORIZED',
        'Kimlik doğrulanamadı',
        'Kullanıcı bulunamadı.',
      );
    }
    return this.view(user);
  }

  view(user: UserRow): UserView {
    const pii = this.pii.decryptJson<UserPii>(user.piiCipher, `user:${user.id}`);
    return {
      id: user.id,
      email: user.email,
      fullName: pii.fullName,
      ...(pii.phone ? { phone: pii.phone } : {}),
      roles: user.roles,
      mfaEnabled: !!user.mfaEnabledAt,
      createdAt: user.createdAt.toISOString(),
    };
  }

  static mfaStatus(user: UserRow, mfa: boolean): MfaStatus {
    if (!isStaff(user.roles)) return 'NOT_REQUIRED';
    if (!user.mfaEnabledAt) return 'SETUP_REQUIRED';
    return mfa ? 'VERIFIED' : 'VERIFICATION_REQUIRED';
  }

  /**
   * Erişim + yenileme jetonu üretir. Personel oturumlarının yenileme ömrü kısadır
   * (`STAFF_REFRESH_TTL_HOURS`); müşteride 30 gün.
   */
  async issue(
    r: Repo,
    user: UserRow,
    familyId = newId('rf', 20),
    beforeInsert?: (newTokenId: string) => Promise<void>,
    mfa = false,
  ): Promise<AuthTokens> {
    const now = this.clock.now();
    const ttlMs = isStaff(user.roles)
      ? this.env.STAFF_REFRESH_TTL_HOURS * 3_600_000
      : REFRESH_TOKEN_TTL_MS;
    const refreshToken = opaqueToken('rt');
    const tokenId = newId('rt');
    await beforeInsert?.(tokenId);
    await r.insertRefreshToken({
      id: tokenId,
      userId: user.id,
      familyId,
      tokenHash: sha256Hex(refreshToken),
      expiresAt: new Date(now.getTime() + ttlMs),
      createdAt: now,
      usedAt: null,
      revokedAt: null,
      replacedById: null,
      mfa,
    });
    return {
      accessToken: await this.tokens.issueAccess(user.id, user.roles, mfa, familyId),
      refreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SEC,
      mfaStatus: AuthService.mfaStatus(user, mfa),
      user: this.view(user),
    };
  }
}

class ReuseRace extends Error {
  constructor(
    readonly familyId: string,
    readonly userId: string,
  ) {
    super('refresh token eşzamanlı kullanım');
  }
}
