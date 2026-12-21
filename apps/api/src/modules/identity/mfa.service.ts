import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { newId } from '../../common/ids';
import { ProblemException } from '../../common/problem';
import { sha256Hex } from '../../common/security/digest';
import { PII_CIPHER, PiiCipher } from '../../common/security/pii-cipher';
import { writeAudit } from '../audit/audit';
import { Repo, STORE, Store } from '../store/store';
import type { UserRow } from '../store/store.types';
import type { MfaVerifyInput } from './auth.schemas';
import { AuthService, AuthTokens } from './auth.service';
import { isStaff } from './principal';
import {
  generateRecoveryCode,
  generateTotpSecret,
  normalizeRecoveryCode,
  otpauthUri,
  verifyTotp,
} from './totp';

export const RECOVERY_CODE_COUNT = 10;
const ISSUER = 'Fırsatmeydanı';

const invalidCode = () =>
  new ProblemException(
    401,
    'MFA_INVALID_CODE',
    'Doğrulama kodu geçersiz',
    'Kod hatalı, süresi geçmiş veya daha önce kullanılmış. Uygulamadaki güncel kodu girin.',
  );

const notStaff = () =>
  new ProblemException(
    403,
    'FORBIDDEN',
    'Bu işlem için yetkiniz yok',
    'İki adımlı doğrulama yalnız personel hesaplarında kullanılır.',
  );

export interface MfaSetup {
  secret: string;
  otpauthUri: string;
}

export interface MfaActivation {
  recoveryCodes: string[];
  tokens: AuthTokens;
}

/**
 * Personel için TOTP (RFC 6238) iki adımlı doğrulama. Sır şifreli saklanır (AAD `mfa:<userId>`), aynı kod
 * ikinci kez kabul edilmez (son adım veritabanında koşullu güncellenir), kurtarma kodları yalnız SHA-256
 * özetiyle tutulur ve tek kullanımlıktır. MFA'yı etkinleştirmek veya kurtarma kodlarını yenilemek kullanıcının
 * diğer oturumlarını kapatır.
 */
@Injectable()
export class MfaService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(PII_CIPHER) private readonly pii: PiiCipher,
    private readonly auth: AuthService,
  ) {}

  async setup(userId: string): Promise<MfaSetup> {
    const now = this.clock.now();
    return this.store.tx(async (r) => {
      const user = await this.staffUser(r, userId);
      if (user.mfaEnabledAt) {
        throw new ProblemException(
          409,
          'MFA_ALREADY_ENABLED',
          'İki adımlı doğrulama zaten etkin',
          'Cihaz değişikliği için yöneticinizden sıfırlama isteyin.',
        );
      }
      const secret = generateTotpSecret();
      await r.updateUser(userId, {
        mfaPendingCipher: this.pii.encrypt(secret, `mfa:${userId}`),
        updatedAt: now,
      });
      await writeAudit(r, now, { type: 'STAFF', id: userId }, 'MFA_SETUP_STARTED', {
        type: 'user',
        id: userId,
      });
      return { secret, otpauthUri: otpauthUri(ISSUER, user.email, secret) };
    });
  }

  async activate(userId: string, code: string): Promise<MfaActivation> {
    const now = this.clock.now();
    const result = await this.store.tx(async (r) => {
      const user = await this.staffUser(r, userId);
      if (user.mfaEnabledAt || !user.mfaPendingCipher) {
        throw new ProblemException(
          409,
          'MFA_SETUP_NOT_STARTED',
          'Önce kurulumu başlatın',
          'Doğrulama uygulamasına eklenecek anahtarı almak için kurulumu başlatın.',
        );
      }
      const secret = this.pii.decrypt(user.mfaPendingCipher, `mfa:${userId}`);
      const step = verifyTotp(secret, code, now.getTime());
      if (step === null) return { ok: false as const };
      await r.updateUser(userId, {
        mfaSecretCipher: user.mfaPendingCipher,
        mfaPendingCipher: null,
        mfaEnabledAt: now,
        mfaLastStep: step,
        updatedAt: now,
      });
      const recoveryCodes = await this.newRecoveryCodes(r, userId);
      await r.revokeUserRefreshTokens(userId, now);
      await writeAudit(r, now, { type: 'STAFF', id: userId }, 'MFA_ENABLED', {
        type: 'user',
        id: userId,
      });
      const fresh = (await r.findUserById(userId))!;
      return {
        ok: true as const,
        recoveryCodes,
        tokens: await this.auth.issue(r, fresh, undefined, undefined, true),
      };
    });
    if (!result.ok) {
      await this.failed(userId, 'totp');
      throw invalidCode();
    }
    return { recoveryCodes: result.recoveryCodes, tokens: result.tokens };
  }

  /** Oturumu TOTP veya kurtarma koduyla doğrular; MFA'lı yeni jeton ailesi döner. */
  async verify(
    userId: string,
    input: MfaVerifyInput,
    /** Doğrulanan (MFA'sız) oturum: MFA'lı aile verildikten sonra kapatılır (oturum listesinde çift kalmasın). */
    sessionId?: string,
  ): Promise<AuthTokens & { recoveryCodesRemaining?: number }> {
    const now = this.clock.now();
    const result = await this.store.tx(async (r) => {
      const user = await this.staffUser(r, userId);
      if (!user.mfaEnabledAt || !user.mfaSecretCipher) {
        throw new ProblemException(
          409,
          'MFA_NOT_ENABLED',
          'İki adımlı doğrulama kurulmamış',
          'Önce doğrulama uygulamanızı hesabınıza ekleyin.',
        );
      }
      let remaining: number | undefined;
      if ('code' in input) {
        const secret = this.pii.decrypt(user.mfaSecretCipher, `mfa:${userId}`);
        const step = verifyTotp(secret, input.code, now.getTime());
        // Aynı (veya daha eski) adımın kodu ikinci kez kabul edilmez.
        if (step === null || !(await r.advanceMfaStep(userId, step))) return null;
      } else {
        const hash = sha256Hex(normalizeRecoveryCode(input.recoveryCode));
        if (!(await r.consumeRecoveryCode(userId, hash, now))) return null;
        remaining = await r.countUnusedRecoveryCodes(userId);
        await writeAudit(
          r,
          now,
          { type: 'STAFF', id: userId },
          'MFA_RECOVERY_CODE_USED',
          { type: 'user', id: userId },
          { remaining },
        );
      }
      await writeAudit(r, now, { type: 'STAFF', id: userId }, 'MFA_VERIFIED', {
        type: 'user',
        id: userId,
      });
      const tokens = await this.auth.issue(r, user, undefined, undefined, true);
      if (sessionId) await r.revokeRefreshFamily(sessionId, now);
      return remaining === undefined ? tokens : { ...tokens, recoveryCodesRemaining: remaining };
    });
    if (!result) {
      await this.failed(userId, 'code' in input ? 'totp' : 'recovery');
      throw invalidCode();
    }
    return result;
  }

  /** Yeni kurtarma kodları (eskiler geçersiz olur). MFA'lı oturum gerekir. */
  async regenerateRecoveryCodes(userId: string): Promise<{ recoveryCodes: string[] }> {
    const now = this.clock.now();
    return this.store.tx(async (r) => {
      const user = await this.staffUser(r, userId);
      if (!user.mfaEnabledAt) {
        throw new ProblemException(409, 'MFA_NOT_ENABLED', 'İki adımlı doğrulama kurulmamış');
      }
      const recoveryCodes = await this.newRecoveryCodes(r, userId);
      await writeAudit(r, now, { type: 'STAFF', id: userId }, 'MFA_RECOVERY_CODES_REGENERATED', {
        type: 'user',
        id: userId,
      });
      return { recoveryCodes };
    });
  }

  private async staffUser(r: Repo, userId: string): Promise<UserRow> {
    const user = await r.findUserById(userId);
    if (!user || user.disabledAt) {
      throw new ProblemException(401, 'UNAUTHORIZED', 'Kimlik doğrulanamadı');
    }
    if (!isStaff(user.roles)) throw notStaff();
    return user;
  }

  private async newRecoveryCodes(r: Repo, userId: string): Promise<string[]> {
    const now = this.clock.now();
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, generateRecoveryCode);
    await r.replaceRecoveryCodes(
      userId,
      codes.map((c) => ({
        id: newId('mrc'),
        userId,
        codeHash: sha256Hex(normalizeRecoveryCode(c)),
        usedAt: null,
        createdAt: now,
      })),
    );
    return codes;
  }

  private async failed(userId: string, method: 'totp' | 'recovery'): Promise<void> {
    await this.store.tx((r) =>
      writeAudit(
        r,
        this.clock.now(),
        { type: 'STAFF', id: userId },
        'MFA_FAILED',
        { type: 'user', id: userId },
        { method },
      ),
    );
  }
}
