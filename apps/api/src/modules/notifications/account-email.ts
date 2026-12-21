import { newId } from '../../common/ids';
import type { PiiCipher } from '../../common/security/pii-cipher';
import type { Repo } from '../store/store';
import type { AccountTemplateId } from './templates';

/** Outbox konusu: hesap e-postası (rezervasyona bağlı değil; `aggregateId` = kullanıcı kimliği). */
export const ACCOUNT_EMAIL_TOPIC = 'notification.account_email';

/** Outbox yükünde bağlantı (tek kullanımlık jeton içerir) şifreli tutulur; AAD kullanıcıya bağlıdır. */
export const accountEmailAad = (userId: string) => `account-email:${userId}`;

export interface AccountEmailPayload {
  template: AccountTemplateId;
  linkCipher?: string;
  validMinutes?: number;
}

/**
 * Hesap e-postasını çağıranın transaction'ında outbox'a yazar (gönderim işçide, commit sonrası).
 * E-posta gerçekten gönderilmez: işleyici Notification tablosuna `mock: true` ile kaydeder.
 */
export async function enqueueAccountEmail(
  r: Repo,
  pii: PiiCipher,
  now: Date,
  userId: string,
  template: AccountTemplateId,
  opts: { link?: string; validMinutes?: number } = {},
): Promise<void> {
  const payload: AccountEmailPayload = {
    template,
    ...(opts.link ? { linkCipher: pii.encrypt(opts.link, accountEmailAad(userId)) } : {}),
    ...(opts.validMinutes ? { validMinutes: opts.validMinutes } : {}),
  };
  await r.insertOutbox({
    id: newId('ob'),
    topic: ACCOUNT_EMAIL_TOPIC,
    aggregateId: userId,
    payload: payload as unknown as Record<string, unknown>,
    status: 'PENDING',
    attempts: 0,
    maxAttempts: 5,
    nextAttemptAt: now,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  });
}
