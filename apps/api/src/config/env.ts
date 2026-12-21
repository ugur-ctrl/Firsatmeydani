import { z } from 'zod';

/**
 * Ortam değişkenleri şeması. Uygulama geçersiz yapılandırmayla açılmaz.
 * Aşama 1: altyapı. Aşama 2: mock sağlayıcı ve arama ayarları. Aşama 4: kimlik, PII şifreleme,
 * sandbox ödeme ve iş kuyruğu ayarları.
 *
 * Sırlar (JWT_SECRET, PII_ENCRYPTION_KEY, SANDBOX_WEBHOOK_SECRET) geliştirme/test ortamında verilmezse
 * açıkça "dev_only" işaretli yer tutucular kullanılır. NODE_ENV=production iken bu yer tutucular,
 * eksik veya zayıf değerler REDDEDİLİR.
 */

/** Yalnız geliştirme/test yer tutucuları. Üretimde reddedilir. */
export const DEV_PLACEHOLDERS = {
  JWT_SECRET: 'dev_only_jwt_secret_DEGISTIR_uretimde_kullanma_0001',
  // 32 bayt: "dev_only_pii_key_DEGISTIR_000001" (base64)
  PII_ENCRYPTION_KEY: Buffer.from('dev_only_pii_key_DEGISTIR_000001', 'utf8').toString('base64'),
  SANDBOX_WEBHOOK_SECRET: 'dev_only_sandbox_webhook_secret_DEGISTIR_0001',
} as const;

const WEAK_MARKERS = ['dev_only', 'change_me', 'changeme', 'degistir', 'secret', 'password'];

function isWeakSecret(value: string): boolean {
  const lower = value.toLowerCase();
  if (WEAK_MARKERS.some((m) => lower.includes(m))) return true;
  // Tek karakter tekrarı veya çok düşük çeşitlilik.
  return new Set(value).size < 10;
}

function decodeKey(value: string): Buffer | null {
  try {
    const buf = Buffer.from(value, 'base64');
    return buf.length === 32 ? buf : null;
  } catch {
    return null;
  }
}

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1')
  .or(z.boolean());

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.string().url().startsWith('postgres'),
    REDIS_URL: z.string().url().startsWith('redis'),
    CORS_ORIGINS: z.string().default(''),
    /** Güvenlik kapısı: canlı sağlayıcı ve gerçek ödeme kesinlikle kapalı (değişiklik Uğur onayı ister). */
    PROVIDER_MODE: z.literal('mock').default('mock'),
    PAYMENT_MODE: z.literal('sandbox').default('sandbox'),
    /** Aşama 2: mock sağlayıcı davranış profili (gecikme, hata, stale, fiyat değişimi oranları). */
    MOCK_PROVIDER_PROFILE: z.enum(['fast', 'realistic', 'chaos']).default('realistic'),
    /** Sağlayıcı başına tek deneme zaman aşımı (ms). */
    PROVIDER_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(2500),
    /** Bu süreden eski doğrulanmış fiyat stale sayılır (sn). */
    OFFER_MAX_AGE_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),

    // ---- Aşama 4 ----
    /** API'nin dışarıdan görünen kök adresi (checkoutUrl üretimi). */
    PUBLIC_BASE_URL: z.string().url().default('http://localhost:3000'),
    /** HS256 erişim jetonu sırrı (en az 32 karakter). */
    JWT_SECRET: z.string().min(32).optional(),
    /** AES-256-GCM PII anahtarı (base64, 32 bayt) ve sürümü. */
    PII_ENCRYPTION_KEY: z.string().optional(),
    PII_KEY_VERSION: z.coerce.number().int().min(1).max(1000).default(1),
    /** Anahtar rotasyonu: önceki anahtar ve sürümü (yalnız çözme için). */
    PII_ENCRYPTION_KEY_PREVIOUS: z.string().optional(),
    PII_KEY_VERSION_PREVIOUS: z.coerce.number().int().min(1).max(1000).optional(),
    /** Sandbox ödeme webhook HMAC sırrı. */
    SANDBOX_WEBHOOK_SECRET: z.string().min(32).optional(),
    /**
     * Sandbox ödeme kuruluşunun davranışı: provizyon destekli (önce provizyon, onaydan sonra tahsilat)
     * veya provizyonsuz (önce tahsilat, başarısız rezervasyonda iade ile telafi).
     */
    SANDBOX_PAYMENT_FLOW: z
      .enum(['AUTHORIZE_THEN_CAPTURE', 'CAPTURE_THEN_COMPENSATE'])
      .default('AUTHORIZE_THEN_CAPTURE'),
    /** Ödeme sonrası dönüş adresi izinli önekleri (virgülle). Açık yönlendirme engeli. */
    PAYMENT_RETURN_URL_ALLOWLIST: z
      .string()
      .default('http://localhost:8081/,http://localhost:19006/,firsatmeydani://'),
    /** Ödeme yapılmazsa rezervasyonun düşeceği süre (dk). */
    BOOKING_PAYMENT_WINDOW_MINUTES: z.coerce.number().int().min(5).max(120).default(20),
    /**
     * Outbox taşıması: `bullmq` (Redis kuyrukları) veya `sync` (yalnız testler: işçi yok, `drain()` elle).
     */
    OUTBOX_TRANSPORT: z.enum(['bullmq', 'sync']).default('bullmq'),
    /**
     * BullMQ işçileri API sürecinde de çalışsın mı. Üretimde `false` + ayrı işçi süreci
     * (`pnpm --filter @firsatmeydani/api worker`) önerilir.
     */
    RUN_WORKERS_IN_API: bool.default(true),
    /** BullMQ anahtar öneki: aynı Redis'i paylaşan ortamlar/süreç grupları birbirinin işini almasın. */
    QUEUE_PREFIX: z
      .string()
      .regex(/^[a-z0-9_-]{1,32}$/)
      .default('fm'),
    /** Outbox tarama aralığı (ms). */
    OUTBOX_POLL_MS: z.coerce.number().int().min(50).max(60_000).default(1000),
    /** Sağlayıcı "beklemede" rezervasyonu kontrol aralığı (ms) ve en fazla kontrol sayısı. */
    PROVIDER_POLL_INTERVAL_MS: z.coerce.number().int().min(100).max(3_600_000).default(30_000),
    PROVIDER_POLL_MAX: z.coerce.number().int().min(1).max(500).default(20),

    // ---- Aşama 5 ----
    /**
     * Express `trust proxy`: ters vekil arkasında istemci IP'si (hız sınırı, audit) için. `false` (varsayılan),
     * atlama sayısı (`1`) veya güvenilen adres/alt ağ listesi (`loopback, 10.0.0.0/8`).
     */
    TRUST_PROXY: z.string().default('false'),
    /** Parola alt sınırı (tek yer). Uğur'un kararıyla 12'ye çıkarılabilir; sözleşmedeki `minLength` ile uyumlu tutulmalı. */
    PASSWORD_MIN_LENGTH: z.coerce.number().int().min(10).max(64).default(10),
    /** Personel yenileme jetonu ömrü (saat). Müşteri jetonu 30 gün. */
    STAFF_REFRESH_TTL_HOURS: z.coerce.number().int().min(1).max(72).default(12),
    /** Log düzeyi (pino, yapılandırılmış JSON). */
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    /** OpenTelemetry OTLP/HTTP uç noktası (ör. http://localhost:4318). Verilmezse izleme/metrik no-op. */
    OTEL_EXPORTER_OTLP_ENDPOINT: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z.url().optional(),
    ),
    OTEL_SERVICE_NAME: z.string().min(1).max(100).default('firsatmeydani-api'),

    // ---- Aşama 6a ----
    /**
     * Parola sıfırlama e-postasındaki bağlantının kökü. Jeton URL parçasında (`#token=…`) taşınır; sunucu
     * loglarına ve Referer başlığına düşmez. E-posta gönderilmez (mock bildirim).
     */
    PASSWORD_RESET_URL: z.url().default('http://localhost:8081/parola-sifirla'),
    /**
     * Zamanlanmış mutabakat (BullMQ tekrarlayan iş, işçi sürecinde): cron deseni. Boş bırakılırsa kapalı.
     * Varsayılan her gün 03:15 (`RECONCILIATION_TZ`). 6 alanlı (saniyeli) desen de kabul edilir.
     */
    RECONCILIATION_CRON: z
      .string()
      .trim()
      .regex(/^$|^(\S+\s+){4,5}\S+$/, { message: '5 veya 6 alanlı cron deseni olmalı' })
      .default('15 3 * * *'),
    RECONCILIATION_TZ: z.string().min(1).max(64).default('Europe/Istanbul'),
    /** Zamanlanmış mutabakatın geriye dönük tarama penceresi (saat). */
    RECONCILIATION_LOOKBACK_HOURS: z.coerce.number().int().min(1).max(744).default(168),
  })
  .superRefine((env, ctx) => {
    const prod = env.NODE_ENV === 'production';
    const secret = (key: 'JWT_SECRET' | 'SANDBOX_WEBHOOK_SECRET') => {
      const v = env[key];
      if (!prod) return;
      if (!v) ctx.addIssue({ code: 'custom', path: [key], message: 'üretimde zorunlu' });
      else if (isWeakSecret(v)) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'zayıf veya varsayılan değer' });
      }
    };
    secret('JWT_SECRET');
    secret('SANDBOX_WEBHOOK_SECRET');
    if (env.PII_ENCRYPTION_KEY !== undefined && !decodeKey(env.PII_ENCRYPTION_KEY)) {
      ctx.addIssue({
        code: 'custom',
        path: ['PII_ENCRYPTION_KEY'],
        message: 'base64 kodlu 32 bayt olmalı',
      });
    }
    if (prod) {
      if (!env.PII_ENCRYPTION_KEY) {
        ctx.addIssue({ code: 'custom', path: ['PII_ENCRYPTION_KEY'], message: 'üretimde zorunlu' });
      } else {
        const key = decodeKey(env.PII_ENCRYPTION_KEY);
        if (
          key &&
          (env.PII_ENCRYPTION_KEY === DEV_PLACEHOLDERS.PII_ENCRYPTION_KEY || new Set(key).size < 16)
        ) {
          ctx.addIssue({
            code: 'custom',
            path: ['PII_ENCRYPTION_KEY'],
            message: 'zayıf veya varsayılan değer',
          });
        }
      }
      if (env.PUBLIC_BASE_URL.startsWith('http://')) {
        ctx.addIssue({
          code: 'custom',
          path: ['PUBLIC_BASE_URL'],
          message: 'üretimde https olmalı',
        });
      }
    }
    if (env.PII_ENCRYPTION_KEY_PREVIOUS !== undefined) {
      if (!decodeKey(env.PII_ENCRYPTION_KEY_PREVIOUS) || !env.PII_KEY_VERSION_PREVIOUS) {
        ctx.addIssue({
          code: 'custom',
          path: ['PII_ENCRYPTION_KEY_PREVIOUS'],
          message: 'base64 32 bayt olmalı ve PII_KEY_VERSION_PREVIOUS verilmeli',
        });
      } else if (env.PII_KEY_VERSION_PREVIOUS === env.PII_KEY_VERSION) {
        ctx.addIssue({
          code: 'custom',
          path: ['PII_KEY_VERSION_PREVIOUS'],
          message: 'güncel sürümden farklı olmalı',
        });
      }
    }
  })
  .transform((env) => ({
    ...env,
    JWT_SECRET: env.JWT_SECRET ?? DEV_PLACEHOLDERS.JWT_SECRET,
    PII_ENCRYPTION_KEY: env.PII_ENCRYPTION_KEY ?? DEV_PLACEHOLDERS.PII_ENCRYPTION_KEY,
    SANDBOX_WEBHOOK_SECRET: env.SANDBOX_WEBHOOK_SECRET ?? DEV_PLACEHOLDERS.SANDBOX_WEBHOOK_SECRET,
  }));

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
