import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { newId, opaqueToken } from '../../common/ids';
import { ProblemException } from '../../common/problem';
import { sha256Hex } from '../../common/security/digest';
import { PII_CIPHER, PiiCipher } from '../../common/security/pii-cipher';
import { ENV, Env } from '../../config/env';
import { writeAudit } from '../audit/audit';
import { enqueueAccountEmail } from '../notifications/account-email';
import { STORE, Store } from '../store/store';
import type { PasswordResetConfirmInput } from './auth.schemas';
import { hashPassword } from './password';

/** Sıfırlama bağlantısının ömrü (dk). Veritabanı da 1 saatten uzun ömrü reddeder (CHECK kısıtı). */
export const PASSWORD_RESET_TTL_MIN = 30;

const invalidToken = () =>
  new ProblemException(
    400,
    'INVALID_RESET_TOKEN',
    'Bağlantı geçersiz',
    'Parola sıfırlama bağlantısı geçersiz, kullanılmış veya süresi dolmuş. Yeni bir bağlantı isteyin.',
  );

/**
 * Parola sıfırlama (ASVS V2.5): tek kullanımlık, 30 dakikalık, veritabanında yalnız SHA-256 özeti tutulan
 * opak jeton. İstek ucu hesabın varlığını sızdırmaz (her durumda 202). Başarılı sıfırlama tüm oturumları
 * (yenileme jetonu aileleri) kapatır; personel hesabında MFA zorunluluğu sürer.
 */
@Injectable()
export class PasswordResetService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(PII_CIPHER) private readonly pii: PiiCipher,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Her durumda sessizce döner (çağıran 202 verir). */
  async request(rawEmail: string): Promise<void> {
    const email = rawEmail.trim().toLowerCase();
    const now = this.clock.now();
    // Jeton her durumda üretilir (iki dalda benzer iş: yanıt süresinden hesap varlığı çıkarılmasın).
    const token = opaqueToken('pr');
    const tokenHash = sha256Hex(token);
    await this.store.tx(async (r) => {
      const user = await r.findUserByEmail(email);
      if (!user || user.disabledAt) return;
      // Önceki kullanılmamış bağlantılar geçersizleşir: aynı anda tek geçerli bağlantı.
      await r.invalidatePasswordResets(user.id, now);
      await r.insertPasswordResetToken({
        id: newId('pr'),
        userId: user.id,
        tokenHash,
        expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MIN * 60_000),
        createdAt: now,
        usedAt: null,
      });
      await enqueueAccountEmail(r, this.pii, now, user.id, 'PASSWORD_RESET', {
        link: `${this.env.PASSWORD_RESET_URL}#token=${encodeURIComponent(token)}`,
        validMinutes: PASSWORD_RESET_TTL_MIN,
      });
      await writeAudit(r, now, { type: 'USER', id: user.id }, 'PASSWORD_RESET_REQUESTED', {
        type: 'user',
        id: user.id,
      });
    });
  }

  async confirm(input: PasswordResetConfirmInput): Promise<void> {
    // Özet transaction dışında hesaplanır (argon2 ~50 ms; bağlantı tutulmasın).
    const passwordHash = await hashPassword(input.password);
    const now = this.clock.now();
    const ok = await this.store.tx(async (r) => {
      const row = await r.consumePasswordResetToken(sha256Hex(input.token), now);
      if (!row) return false;
      const user = await r.findUserById(row.userId);
      if (!user || user.disabledAt) return false;
      await r.updateUser(user.id, { passwordHash, updatedAt: now });
      await r.invalidatePasswordResets(user.id, now);
      const revoked = await r.revokeUserRefreshTokens(user.id, now);
      await enqueueAccountEmail(r, this.pii, now, user.id, 'PASSWORD_CHANGED');
      await writeAudit(
        r,
        now,
        { type: 'USER', id: user.id },
        'PASSWORD_RESET_COMPLETED',
        { type: 'user', id: user.id },
        { revokedRefreshTokens: revoked },
      );
      return true;
    });
    if (!ok) throw invalidToken();
  }
}
