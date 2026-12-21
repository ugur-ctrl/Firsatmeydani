import { z } from 'zod';
import { COMMON_PASSWORD_MESSAGE, isCommonPassword } from '../../common/security/common-passwords';

const email = z.email({ error: 'Geçerli bir e-posta adresi girin.' }).max(254);
export const phoneSchema = z.string().regex(/^\+[1-9][0-9]{7,14}$/, {
  error: 'Telefon uluslararası biçimde olmalı (ör. +905551112233).',
});

/**
 * Parola alt sınırı tek yerden gelir (`PASSWORD_MIN_LENGTH`, varsayılan 10). 12'ye çıkarılırsa sözleşmedeki
 * `RegisterRequest.password.minLength` de güncellenmeli.
 */
export const PASSWORD_MIN_LENGTH_DEFAULT = 10;

/** Yeni parola kuralı (kayıt, sıfırlama): alt sınır + yaygın/sızmış parola listesi (çevrimdışı). */
export function newPasswordSchema(passwordMin: number) {
  return z
    .string()
    .min(passwordMin, { error: `Parola en az ${passwordMin} karakter olmalı.` })
    .max(128)
    .refine((p) => !isCommonPassword(p), { error: COMMON_PASSWORD_MESSAGE });
}

export function registerSchemaFor(passwordMin: number) {
  return z.strictObject({
    email,
    password: newPasswordSchema(passwordMin),
    fullName: z.string().trim().min(2).max(120),
    phone: phoneSchema.optional(),
    kvkkConsent: z.literal(true, { error: 'KVKK aydınlatma metni onaylanmalı.' }),
    marketingConsent: z.boolean().default(false),
  });
}

export const registerSchema = registerSchemaFor(PASSWORD_MIN_LENGTH_DEFAULT);

export const loginSchema = z.strictObject({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
});

export const passwordResetRequestSchema = z.strictObject({ email: z.email().max(254) });

/** Sıfırlama jetonu: `pr_` + 43 karakter base64url (32 bayt). */
const resetToken = z.string().regex(/^pr_[A-Za-z0-9_-]{43}$/, { error: 'Bağlantı geçersiz.' });

export function passwordResetConfirmSchemaFor(passwordMin: number) {
  return z.strictObject({ token: resetToken, password: newPasswordSchema(passwordMin) });
}

export type PasswordResetConfirmInput = z.infer<ReturnType<typeof passwordResetConfirmSchemaFor>>;

export const sessionIdParamSchema = z.string().regex(/^rf_[A-Za-z0-9]{1,40}$/, {
  error: 'Geçersiz oturum kimliği.',
});

export const refreshSchema = z.strictObject({ refreshToken: z.string().min(1).max(200) });

export const mfaCodeSchema = z.strictObject({
  code: z.string().regex(/^[0-9]{6}$/, { error: '6 haneli kodu girin.' }),
});

export const mfaVerifySchema = z.union([
  mfaCodeSchema,
  z.strictObject({
    recoveryCode: z
      .string()
      .regex(/^[A-Za-z2-7]{4}-?[A-Za-z2-7]{4}-?[A-Za-z2-7]{4}-?[A-Za-z2-7]{4}$/, {
        error: 'Kurtarma kodunu XXXX-XXXX-XXXX-XXXX biçiminde girin.',
      }),
  }),
]);

export type MfaVerifyInput = z.infer<typeof mfaVerifySchema>;

export const pageQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
