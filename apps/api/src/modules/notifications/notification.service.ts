import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { newId } from '../../common/ids';
import { maskEmail } from '../../common/security/mask';
import { PII_CIPHER, PiiCipher } from '../../common/security/pii-cipher';
import type { BookingPii } from '../booking/booking.pii';
import { Repo, STORE, Store } from '../store/store';
import type { BookingRow, NotificationRow, UserRow } from '../store/store.types';
import {
  AccountTemplateId,
  AccountTemplateVars,
  formatTry,
  render,
  renderAccount,
  TemplateId,
} from './templates';

/**
 * E-posta bildirimi MOCK'tur: hiçbir e-posta gönderilmez. İleti Notification tablosuna `mock: true`
 * ile yazılır; alıcı adresi ve gövde şifreli, listede yalnız maskeli alıcı görünür.
 */
@Injectable()
export class NotificationService {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(PII_CIPHER) private readonly pii: PiiCipher,
  ) {}

  async record(
    r: Repo,
    booking: BookingRow,
    template: TemplateId,
    extra: { amountMinor?: number } = {},
  ): Promise<NotificationRow> {
    const pii = this.pii.decryptJson<BookingPii>(booking.piiCipher, `booking:${booking.id}`);
    const first = pii.travellers?.[0] ?? pii.guests?.[0];
    const name = first ? `${first.firstName} ${first.lastName}` : 'Değerli müşterimiz';
    const msg = render(template, {
      name,
      bookingId: booking.id,
      summary: booking.summary,
      product: booking.productType,
      reference: booking.providerReference,
      amount: formatTry(extra.amountMinor ?? booking.totalMinor),
    });
    const id = newId('ntf');
    const row: NotificationRow = {
      id,
      userId: booking.userId,
      bookingId: booking.id,
      channel: 'EMAIL',
      template,
      subject: msg.subject,
      bodyCipher: this.pii.encryptJson(
        { to: pii.contact.email, body: msg.body },
        `notification:${id}`,
      ),
      recipientMasked: maskEmail(pii.contact.email),
      mock: true,
      createdAt: this.clock.now(),
    };
    await r.insertNotification(row);
    return row;
  }

  /** Hesap bildirimi (parola sıfırlama vb.): rezervasyona bağlı değildir, alıcı hesabın e-postasıdır. */
  async recordAccount(
    r: Repo,
    user: UserRow,
    template: AccountTemplateId,
    vars: Omit<AccountTemplateVars, 'name'> = {},
  ): Promise<NotificationRow> {
    const pii = this.pii.decryptJson<{ fullName?: string }>(user.piiCipher, `user:${user.id}`);
    const msg = renderAccount(template, { name: pii.fullName ?? 'Değerli müşterimiz', ...vars });
    const id = newId('ntf');
    const row: NotificationRow = {
      id,
      userId: user.id,
      bookingId: null,
      channel: 'EMAIL',
      template,
      subject: msg.subject,
      bodyCipher: this.pii.encryptJson({ to: user.email, body: msg.body }, `notification:${id}`),
      recipientMasked: maskEmail(user.email),
      mock: true,
      createdAt: this.clock.now(),
    };
    await r.insertNotification(row);
    return row;
  }

  async listForUser(userId: string, cursor: string | null, limit: number) {
    const page = await this.store.tx((r) => r.listNotificationsByUser(userId, cursor, limit));
    return { items: page.items.map(present), nextCursor: page.nextCursor };
  }

  /** Testler/backoffice: gövdeyi çözerek okur. */
  readBody(n: NotificationRow): { to: string; body: string } {
    return this.pii.decryptJson(n.bodyCipher, `notification:${n.id}`);
  }
}

export function present(n: NotificationRow) {
  return {
    id: n.id,
    channel: n.channel,
    template: n.template,
    subject: n.subject,
    ...(n.bookingId ? { bookingId: n.bookingId } : {}),
    mock: true as const,
    createdAt: n.createdAt.toISOString(),
  };
}
