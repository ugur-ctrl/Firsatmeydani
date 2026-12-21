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

export const STORE = Symbol('STORE');

/** İyimser kilit çakışması: kayıt okunduktan sonra başka bir işlem tarafından değiştirildi. */
export class OptimisticLockError extends Error {
  constructor(entity: string, id: string) {
    super(`İyimser kilit çakışması: ${entity} ${id}`);
    this.name = 'OptimisticLockError';
  }
}

export class UniqueViolationError extends Error {
  constructor(what: string) {
    super(`Tekillik ihlali: ${what}`);
    this.name = 'UniqueViolationError';
  }
}

export type BookingPatch = Partial<Omit<BookingRow, 'id' | 'version' | 'createdAt'>>;

/** Tek transaction içindeki işlemler. Tüm yazımlar aynı commit'te kalıcılaşır veya hiçbiri. */
export interface Repo {
  /**
   * Transaction başarıyla commit edildikten sonra çalışacak yan etkisiz iş (metrik sayacı vb.).
   * Geri alınan transaction'da çalışmaz.
   */
  afterCommit(fn: () => void): void;

  // Kimlik
  insertUser(u: UserRow): Promise<void>;
  findUserById(id: string): Promise<UserRow | null>;
  findUserByEmail(email: string): Promise<UserRow | null>;
  insertRefreshToken(t: RefreshTokenRow): Promise<void>;
  findRefreshTokenByHash(hash: string): Promise<RefreshTokenRow | null>;
  /** Yalnız henüz kullanılmamış/iptal edilmemiş jetonu kullanıldı işaretler; başarılıysa true. */
  markRefreshTokenUsed(id: string, at: Date, replacedById: string): Promise<boolean>;
  revokeRefreshFamily(familyId: string, at: Date): Promise<number>;
  /**
   * Kullanıcının tüm etkin yenileme jetonlarını iptal eder (MFA değişimi, parola sıfırlama, hesap kapatma).
   * `exceptFamilyId` verilirse o oturum korunur ("diğer oturumları kapat").
   */
  revokeUserRefreshTokens(userId: string, at: Date, exceptFamilyId?: string): Promise<number>;
  /** Kullanıcının etkin oturumları (yeniden eskiye, son etkinliğe göre). */
  listActiveSessions(userId: string, now: Date): Promise<SessionRow[]>;
  /** Jeton ailesinde etkin (iptal edilmemiş, kullanılmamış, süresi dolmamış) jeton var mı. */
  isSessionActive(familyId: string, now: Date): Promise<boolean>;
  insertPasswordResetToken(t: PasswordResetTokenRow): Promise<void>;
  /** Kullanıcının kullanılmamış sıfırlama jetonlarını geçersiz kılar (yeni istek, başarılı sıfırlama). */
  invalidatePasswordResets(userId: string, at: Date): Promise<number>;
  /**
   * Jetonu koşullu olarak kullanıldı işaretler (kullanılmamış ve süresi dolmamışsa). Başarılıysa satırı döner;
   * aksi halde null (tek kullanım ve eşzamanlı kullanım engeli).
   */
  consumePasswordResetToken(tokenHash: string, now: Date): Promise<PasswordResetTokenRow | null>;
  updateUser(id: string, patch: Partial<Omit<UserRow, 'id' | 'createdAt'>>): Promise<void>;
  /**
   * TOTP adımını koşullu yazar: yalnız kayıtlı adım yoksa veya daha küçükse günceller (tekrar kullanım ve
   * eşzamanlı kullanım engeli). Başarılıysa true.
   */
  advanceMfaStep(userId: string, step: number): Promise<boolean>;
  /** Kullanıcının kurtarma kodlarını siler ve yenilerini ekler. */
  replaceRecoveryCodes(userId: string, rows: MfaRecoveryCodeRow[]): Promise<void>;
  /** Kullanılmamış kodu kullanıldı işaretler; başarılıysa true. */
  consumeRecoveryCode(userId: string, codeHash: string, at: Date): Promise<boolean>;
  countUnusedRecoveryCodes(userId: string): Promise<number>;

  // Rezervasyon
  insertBooking(b: BookingRow): Promise<void>;
  findBooking(id: string): Promise<BookingRow | null>;
  /** `expectedVersion` eşleşmezse OptimisticLockError. Sürüm 1 artar. */
  updateBooking(id: string, expectedVersion: number, patch: BookingPatch): Promise<BookingRow>;
  listBookingsByUser(
    userId: string,
    cursor: string | null,
    limit: number,
  ): Promise<Page<BookingRow>>;
  listBookingsExpiring(
    statuses: BookingStatus[],
    before: Date,
    limit: number,
  ): Promise<BookingRow[]>;
  /** Kör indeksi güncel anahtarla hesaplanmamış rezervasyonlar (kimliğe göre artan; toplu yeniden indeksleme). */
  listBookingsForReindex(
    currentVersion: number,
    afterId: string | null,
    limit: number,
  ): Promise<BookingRow[]>;
  /** Yalnız kör indeksi yazar (sürüm/iyimser kilit değişmez; iş verisine dokunmaz). */
  setContactEmailHash(id: string, hash: string, version: number): Promise<void>;
  /** Personel araması (yeniden eskiye). */
  searchBookings(q: BookingSearch, cursor: string | null, limit: number): Promise<Page<BookingRow>>;
  insertTransition(t: BookingTransitionRow): Promise<void>;
  listTransitions(bookingId: string): Promise<BookingTransitionRow[]>;
  insertAudit(e: AuditEventRow): Promise<void>;
  listAudit(entityType: string, entityId: string): Promise<AuditEventRow[]>;
  /** Audit sorgusu (yeniden eskiye, `at` + id imleci). Audit yalnız eklenir; güncelleme/silme yöntemi yok. */
  queryAudit(q: AuditQuery, cursor: string | null, limit: number): Promise<Page<AuditEventRow>>;

  // Ödeme
  insertPaymentSession(s: PaymentSessionRow): Promise<void>;
  findPaymentSession(id: string): Promise<PaymentSessionRow | null>;
  updatePaymentSession(id: string, patch: Partial<PaymentSessionRow>): Promise<void>;
  listPaymentSessions(bookingId: string): Promise<PaymentSessionRow[]>;
  insertPayment(p: PaymentRow): Promise<void>;
  findPayment(id: string): Promise<PaymentRow | null>;
  findPaymentBySession(sessionId: string): Promise<PaymentRow | null>;
  listPayments(bookingId: string): Promise<PaymentRow[]>;
  listPaymentsByBookings(bookingIds: string[]): Promise<PaymentRow[]>;
  updatePayment(id: string, patch: Partial<PaymentRow>): Promise<void>;
  insertRefund(r: RefundRow): Promise<void>;
  findRefundByPsp(pspReference: string): Promise<RefundRow | null>;
  listRefunds(bookingId: string): Promise<RefundRow[]>;
  listRefundsByBookings(bookingIds: string[]): Promise<RefundRow[]>;
  findRefund(id: string): Promise<RefundRow | null>;
  listRefundsByStatus(
    statuses: RefundRow['status'][],
    cursor: string | null,
    limit: number,
  ): Promise<Page<RefundRow>>;
  updateRefund(id: string, patch: Partial<RefundRow>): Promise<void>;
  insertCancellation(c: CancellationRequestRow): Promise<void>;
  findCancellation(id: string): Promise<CancellationRequestRow | null>;
  listCancellations(bookingId: string): Promise<CancellationRequestRow[]>;
  listCancellationsByStatus(
    statuses: CancellationRequestRow['status'][],
    type: CancellationRequestRow['type'] | null,
    cursor: string | null,
    limit: number,
  ): Promise<Page<CancellationRequestRow>>;
  updateCancellation(id: string, patch: Partial<CancellationRequestRow>): Promise<void>;

  // Idempotency
  findIdempotency(scope: string, key: string): Promise<IdempotencyRow | null>;
  /** Tekil (scope, key) için ekler; zaten varsa false (istisna atmaz, transaction bozulmaz). */
  tryInsertIdempotency(r: IdempotencyRow): Promise<boolean>;
  updateIdempotency(id: string, patch: Partial<IdempotencyRow>): Promise<void>;
  deleteIdempotency(id: string): Promise<void>;

  // Outbox
  insertOutbox(e: OutboxRow): Promise<void>;
  findOutbox(id: string): Promise<OutboxRow | null>;
  listDueOutbox(now: Date, limit: number): Promise<OutboxRow[]>;
  /** Durum geçişini koşullu yapar (talep etme kilidi); başarılıysa true. */
  updateOutboxIf(
    id: string,
    expected: OutboxRow['status'],
    patch: Partial<OutboxRow>,
  ): Promise<boolean>;
  listOutbox(aggregateId: string): Promise<OutboxRow[]>;
  listDeadOutbox(limit: number): Promise<OutboxRow[]>;
  /** PROCESSING'de takılı kalanları (süreç çöktü) PENDING'e döndürür. */
  requeueStuckOutbox(olderThan: Date, now: Date): Promise<number>;

  // Webhook ve bildirim
  /** (provider, eventId) tekil; tekrar gelirse false. */
  tryInsertWebhookEvent(e: WebhookEventRow): Promise<boolean>;
  updateWebhookEvent(id: string, patch: Partial<WebhookEventRow>): Promise<void>;
  insertNotification(n: NotificationRow): Promise<void>;
  listNotificationsByUser(
    userId: string,
    cursor: string | null,
    limit: number,
  ): Promise<Page<NotificationRow>>;
  listNotificationsByBooking(bookingId: string): Promise<NotificationRow[]>;
}

export interface Store {
  /** Fonksiyonu tek transaction içinde çalıştırır; hata fırlarsa tüm yazımlar geri alınır. */
  tx<T>(fn: (r: Repo) => Promise<T>): Promise<T>;
}

/** İyimser kilit çakışmasında tüm transaction'ı birkaç kez yeniden dener. */
export async function txWithRetry<T>(
  store: Store,
  fn: (r: Repo) => Promise<T>,
  attempts = 4,
): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await store.tx(fn);
    } catch (err) {
      if (!(err instanceof OptimisticLockError) || i >= attempts) throw err;
    }
  }
}

/** Sayfalama imleci: `createdAt|id` (yeniden eskiye). */
export function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`, 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string | null): { createdAt: Date; id: string } | null {
  if (!cursor) return null;
  const [iso, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  const createdAt = new Date(iso ?? '');
  if (!id || Number.isNaN(createdAt.getTime())) return null;
  return { createdAt, id };
}
