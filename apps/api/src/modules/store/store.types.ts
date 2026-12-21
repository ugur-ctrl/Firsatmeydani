/**
 * Aşama 4 kalıcı kayıt tipleri (rezervasyon, ödeme, kimlik, outbox, audit). Alan adları Prisma
 * modeliyle birebir aynıdır; bellek içi depo (testler) ve Prisma deposu aynı tipleri kullanır.
 * Para tutarları kuruş (tamsayı). PII alanları yalnız şifreli (`*Cipher`) tutulur.
 */

export type BookingStatus =
  | 'DRAFT'
  | 'REPRICING'
  | 'PRICE_CHANGED'
  | 'AWAITING_PAYMENT'
  | 'PAYMENT_AUTHORIZED'
  | 'BOOKING_PENDING'
  | 'CONFIRMED'
  | 'CAPTURED'
  | 'FULFILLED'
  | 'PAYMENT_FAILED'
  | 'BOOKING_FAILED'
  | 'VOID_OR_REFUND_PENDING'
  | 'REFUNDED'
  | 'REQUIRES_MANUAL_REVIEW'
  | 'FAILED'
  | 'EXPIRED'
  | 'CANCELLATION_REQUESTED'
  | 'CANCELLED';

export type PaymentStatus =
  | 'NONE'
  | 'PENDING'
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'VOIDED'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'
  | 'FAILED';

export type PaymentFlow = 'AUTHORIZE_THEN_CAPTURE' | 'CAPTURE_THEN_COMPENSATE';
export type UserRole = 'CUSTOMER' | 'SUPPORT' | 'OPERATIONS' | 'FINANCE' | 'ADMIN';
export type ProductType = 'FLIGHT' | 'HOTEL';

export interface UserRow {
  id: string;
  /** Küçük harfe çevrilmiş e-posta (giriş kimliği, tekil). */
  email: string;
  passwordHash: string;
  /** { fullName, phone? } şifreli. */
  piiCipher: string;
  piiKeyVersion: number;
  roles: UserRole[];
  marketingConsent: boolean;
  kvkkConsentAt: Date;
  createdAt: Date;
  updatedAt: Date;
  /** TOTP sırrı (şifreli, AAD `mfa:<userId>`); `mfaEnabledAt` doluysa etkin. */
  mfaSecretCipher: string | null;
  /** Kurulumu sürmekte olan sır (şifreli). */
  mfaPendingCipher: string | null;
  mfaEnabledAt: Date | null;
  /** Son kabul edilen TOTP adımı (tekrar kullanım engeli). */
  mfaLastStep: number | null;
  disabledAt: Date | null;
}

export interface MfaRecoveryCodeRow {
  id: string;
  userId: string;
  codeHash: string;
  usedAt: Date | null;
  createdAt: Date;
}

/** Parola sıfırlama jetonu (yalnız SHA-256 özeti saklanır). */
export interface PasswordResetTokenRow {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  usedAt: Date | null;
}

/** Etkin oturum = süresi dolmamış, iptal edilmemiş, henüz kullanılmamış yenileme jetonu olan jeton ailesi. */
export interface SessionRow {
  /** Jeton ailesi kimliği (erişim jetonunda `sid`). */
  id: string;
  userId: string;
  createdAt: Date;
  lastActiveAt: Date;
  expiresAt: Date;
  mfa: boolean;
}

export interface RefreshTokenRow {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  replacedById: string | null;
  /** Aile MFA ile doğrulanmış oturuma mı ait (yenilemede korunur). */
  mfa: boolean;
}

export interface BookingRow {
  id: string;
  userId: string | null;
  guestTokenHash: string | null;
  productType: ProductType;
  offerId: string;
  providerId: string;
  providerName: string;
  providerIsMock: boolean;
  /** Sunucu içi; API'de dışarı verilmez. */
  providerOfferRef: string;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentFlow: PaymentFlow;
  totalMinor: number;
  currency: string;
  previousTotalMinor: number | null;
  priceChangedAt: Date | null;
  priceVerifiedAt: Date | null;
  priceAcceptedAt: Date | null;
  holdId: string | null;
  holdExpiresAt: Date | null;
  /** Sağlayıcı yanıtındaki referans (beklemede iken de dolu olabilir). */
  providerBookingRef: string | null;
  /** Kesin PNR/voucher: yalnız sağlayıcı CONFIRMED döndüğünde yazılır. */
  providerReference: string | null;
  providerTotalMinor: number | null;
  providerCurrency: string | null;
  /** book() çağrısı başlamadan önce yazılır; sonuçsuz tekrar çalıştırma manuel incelemeye gider. */
  bookAttemptedAt: Date | null;
  pollCount: number;
  summary: string;
  /** { contact, travellers?, guests? } şifreli. */
  piiCipher: string;
  piiKeyVersion: number;
  /** İletişim e-postasının kör indeksi (personel araması). */
  contactEmailHash: string | null;
  /** Kör indeksin hesaplandığı PII anahtar sürümü (null: bilinmiyor). */
  contactEmailHashVersion: number | null;
  expiresAt: Date | null;
  /** İyimser kilit. */
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface BookingTransitionRow {
  id: string;
  bookingId: string;
  fromStatus: BookingStatus | null;
  toStatus: BookingStatus;
  actor: string;
  reason: string | null;
  note: string | null;
  at: Date;
}

export interface AuditEventRow {
  id: string;
  at: Date;
  actorType: 'USER' | 'GUEST' | 'SYSTEM' | 'PSP' | 'STAFF';
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  data: Record<string, unknown> | null;
}

export type PaymentSessionStatus = 'OPEN' | 'COMPLETED' | 'EXPIRED';

export interface PaymentSessionRow {
  id: string;
  bookingId: string;
  amountMinor: number;
  currency: string;
  flow: PaymentFlow;
  status: PaymentSessionStatus;
  returnUrl: string;
  expiresAt: Date;
  createdAt: Date;
  completedAt: Date | null;
}

/** Ödeme kaydı (oturum başına bir tane). Booking.paymentStatus, rezervasyonun asıl ödemesinden türetilir. */
export interface PaymentRow {
  id: string;
  bookingId: string;
  sessionId: string;
  status: PaymentStatus;
  amountMinor: number;
  capturedMinor: number;
  refundedMinor: number;
  currency: string;
  pspReference: string | null;
  failureCode: string | null;
  /** Rezervasyonun asıl ödemesi mi (çift ödemede ikincisi false olur ve iade edilir). */
  primary: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** AWAITING_APPROVAL/REJECTED yalnız personel iadelerinde (dört göz onayı). */
export type RefundStatus = 'AWAITING_APPROVAL' | 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REJECTED';

export interface RefundRow {
  id: string;
  bookingId: string;
  paymentId: string;
  amountMinor: number;
  currency: string;
  status: RefundStatus;
  reason: string;
  pspReference: string | null;
  requestedBy: string | null;
  decidedBy: string | null;
  decidedAt: Date | null;
  /** Personel notu (PII maskelenmiş). */
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type CancellationType = 'CANCEL' | 'CHANGE';
export type CancellationStatus = 'RECEIVED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'COMPLETED';

export interface CancellationRequestRow {
  id: string;
  bookingId: string;
  type: CancellationType;
  reason: string;
  noteCipher: string | null;
  status: CancellationStatus;
  estimatedRefundMinor: number | null;
  currency: string;
  policySummary: string;
  previousStatus: BookingStatus | null;
  decidedBy: string | null;
  decidedAt: Date | null;
  /** Personel karar notu (PII maskelenmiş). */
  decisionNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IdempotencyRow {
  id: string;
  scope: string;
  key: string;
  requestHash: string;
  status: 'IN_PROGRESS' | 'COMPLETED';
  responseStatus: number | null;
  /** Yanıt gövdesi şifreli (misafir jetonu içerebilir). */
  responseCipher: string | null;
  createdAt: Date;
  expiresAt: Date;
}

export type OutboxStatus = 'PENDING' | 'PROCESSING' | 'DONE' | 'DEAD';

export interface OutboxRow {
  id: string;
  topic: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  status: OutboxStatus;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: Date;
  lastError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WebhookEventRow {
  id: string;
  provider: string;
  eventId: string;
  type: string;
  payloadHash: string;
  result: string | null;
  receivedAt: Date;
}

export interface NotificationRow {
  id: string;
  userId: string | null;
  bookingId: string | null;
  channel: 'EMAIL';
  template: string;
  subject: string;
  /** Alıcı adresi ve gövde şifreli. */
  bodyCipher: string;
  recipientMasked: string;
  mock: boolean;
  createdAt: Date;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Personel rezervasyon araması. Tüm alanlar isteğe bağlı ve VE ile birleşir. */
export interface BookingSearch {
  statuses?: BookingStatus[];
  productType?: ProductType;
  id?: string;
  userId?: string;
  /** Kör indeks; anahtar rotasyonu sürerken güncel + önceki anahtarın indeksleri birlikte aranır. */
  contactEmailHash?: string | string[];
  providerReference?: string;
  createdFrom?: Date;
  createdTo?: Date;
}

export interface AuditQuery {
  entityType?: string;
  entityId?: string;
  actorId?: string;
  action?: string;
  from?: Date;
  to?: Date;
}
