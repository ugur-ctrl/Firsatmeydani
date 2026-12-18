import { z } from 'zod';

/**
 * Ortam değişkenleri şeması. Uygulama geçersiz yapılandırmayla açılmaz.
 * Aşama 1: altyapı. Aşama 2: mock sağlayıcı ve arama ayarları. Ödeme değişkenleri Aşama 4'te.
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
  /** Aşama 2: mock sağlayıcı davranış profili (gecikme, hata, stale, fiyat değişimi oranları). */
  MOCK_PROVIDER_PROFILE: z.enum(['fast', 'realistic', 'chaos']).default('realistic'),
  /** Sağlayıcı başına tek deneme zaman aşımı (ms). */
  PROVIDER_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(2500),
  /** Bu süreden eski doğrulanmış fiyat stale sayılır (sn). */
  OFFER_MAX_AGE_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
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
