import { z } from 'zod';
import { moneySchema } from '../booking/booking.schemas';

const BOOKING_STATUSES = [
  'DRAFT',
  'REPRICING',
  'PRICE_CHANGED',
  'AWAITING_PAYMENT',
  'PAYMENT_AUTHORIZED',
  'BOOKING_PENDING',
  'CONFIRMED',
  'CAPTURED',
  'FULFILLED',
  'PAYMENT_FAILED',
  'BOOKING_FAILED',
  'VOID_OR_REFUND_PENDING',
  'REFUNDED',
  'REQUIRES_MANUAL_REVIEW',
  'FAILED',
  'EXPIRED',
  'CANCELLATION_REQUESTED',
  'CANCELLED',
] as const;

const limit = z.coerce.number().int().min(1).max(100).default(25);
const cursor = z.string().max(200).optional();
const dateTime = z.iso.datetime({ offset: true, error: 'ISO 8601 tarih-saat bekleniyor.' });

/** Personel gerekçesi: zorunlu, en az 10 karakter (denetim izi için anlamlı açıklama). */
export const staffReason = z
  .string()
  .trim()
  .min(10, { error: 'Gerekçe en az 10 karakter olmalı.' })
  .max(500);

export const adminBookingQuerySchema = z.strictObject({
  status: z
    .string()
    .transform((s) =>
      s
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.enum(BOOKING_STATUSES)).max(18))
    .optional(),
  productType: z.enum(['FLIGHT', 'HOTEL']).optional(),
  /** İşlem no (`bk_…`), iletişim e-postası veya sağlayıcı rezervasyon kodu (PNR/voucher). */
  q: z.string().trim().min(3).max(254).optional(),
  createdFrom: dateTime.optional(),
  createdTo: dateTime.optional(),
  cursor,
  limit,
});
export type AdminBookingQuery = z.infer<typeof adminBookingQuerySchema>;

export const pageOnlySchema = z.strictObject({ cursor, limit });

export const RESOLVABLE = [
  'CONFIRMED',
  'CAPTURED',
  'FULFILLED',
  'VOID_OR_REFUND_PENDING',
  'REFUNDED',
  'CANCELLED',
  'FAILED',
] as const;

export const resolveSchema = z.strictObject({
  toStatus: z.enum(RESOLVABLE),
  reason: staffReason,
  /** CONFIRMED için zorunlu (sağlayıcıda doğrulanmış PNR/voucher). */
  providerReference: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{4,64}$/, { error: 'Geçerli bir rezervasyon kodu girin.' })
    .optional(),
  /** İyimser kilit: personelin gördüğü sürüm (eşleşmezse 409). */
  expectedVersion: z.number().int().min(0).optional(),
});
export type ResolveInput = z.infer<typeof resolveSchema>;

export const refundQuerySchema = z.strictObject({
  status: z
    .string()
    .transform((s) =>
      s
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    )
    .pipe(
      z.array(z.enum(['AWAITING_APPROVAL', 'PENDING', 'SUCCEEDED', 'FAILED', 'REJECTED'])).min(1),
    )
    .optional(),
  cursor,
  limit,
});

export const staffRefundSchema = z.strictObject({
  amount: moneySchema,
  reasonCode: z.enum(['GOODWILL', 'PROVIDER_REFUND', 'SERVICE_FAILURE', 'OTHER']),
  note: staffReason,
});
export type StaffRefundInput = z.infer<typeof staffRefundSchema>;

export const decisionNoteSchema = z.strictObject({ note: staffReason });

export const cancellationQuerySchema = z.strictObject({
  status: z
    .string()
    .transform((s) =>
      s
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.enum(['RECEIVED', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'COMPLETED'])).min(1))
    .optional(),
  type: z.enum(['CANCEL', 'CHANGE']).optional(),
  cursor,
  limit,
});

export const cancellationDecisionSchema = z.strictObject({
  decision: z.enum(['APPROVE', 'REJECT', 'COMPLETE']),
  note: staffReason,
});
export type CancellationDecisionInput = z.infer<typeof cancellationDecisionSchema>;

export const reconciliationQuerySchema = z
  .strictObject({ from: dateTime, to: dateTime })
  .refine((q) => new Date(q.from) < new Date(q.to), {
    error: '`from`, `to`dan önce olmalı.',
    path: ['to'],
  })
  .refine((q) => new Date(q.to).getTime() - new Date(q.from).getTime() <= 31 * 86_400_000, {
    error: 'Aralık en fazla 31 gün olabilir.',
    path: ['to'],
  });

export const auditQuerySchema = z.strictObject({
  entityType: z
    .enum(['booking', 'user', 'refund', 'cancellation', 'outbox', 'admin', 'reconciliation'])
    .optional(),
  entityId: z.string().max(64).optional(),
  actorId: z.string().max(64).optional(),
  action: z
    .string()
    .regex(/^[A-Z_]{3,64}$/)
    .optional(),
  from: dateTime.optional(),
  to: dateTime.optional(),
  cursor,
  limit,
});
export type AuditQueryInput = z.infer<typeof auditQuerySchema>;

/** ADMIN: personel oturumlarını kapatma (gerekçe zorunlu; sessionId verilmezse tüm oturumlar). */
export const staffSessionRevokeSchema = z.strictObject({
  reason: staffReason,
  sessionId: z
    .string()
    .regex(/^rf_[A-Za-z0-9]{1,40}$/, { error: 'Geçersiz oturum kimliği.' })
    .optional(),
});

export type StaffSessionRevokeInput = z.infer<typeof staffSessionRevokeSchema>;

export const userIdParamSchema = z
  .string()
  .regex(/^usr_[A-Za-z0-9]{1,40}$/, { error: 'Geçersiz kullanıcı kimliği.' });
