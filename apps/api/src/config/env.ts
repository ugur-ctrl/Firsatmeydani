import { z } from 'zod';

/**
 * Ortam değişkenleri şeması. Uygulama geçersiz yapılandırmayla açılmaz.
 * Aşama 1: yalnız altyapı değişkenleri. Sağlayıcı/ödeme değişkenleri ilgili aşamada eklenir.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().url().startsWith('postgres'),
  REDIS_URL: z.string().url().startsWith('redis'),
  CORS_ORIGINS: z.string().default(''),
  /** Güvenlik kapısı: Aşama 1'de canlı sağlayıcı ve gerçek ödeme kesinlikle kapalı. */
  PROVIDER_MODE: z.literal('mock').default('mock'),
  PAYMENT_MODE: z.literal('sandbox').default('sandbox'),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Geçersiz ortam yapılandırması: ${issues}`);
  }
  return parsed.data;
}

export const ENV = Symbol('ENV');
