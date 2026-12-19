import { loadEnv } from './env';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
};

describe('loadEnv', () => {
  it('geçerli yapılandırmayı varsayılanlarla yükler', () => {
    const env = loadEnv(base);
    expect(env.API_PORT).toBe(3000);
    expect(env.PROVIDER_MODE).toBe('mock');
    expect(env.PAYMENT_MODE).toBe('sandbox');
  });

  it('DATABASE_URL eksikse açılmaz', () => {
    expect(() => loadEnv({ REDIS_URL: base.REDIS_URL })).toThrow(/DATABASE_URL/);
  });

  it('canlı sağlayıcı modunu reddeder (Aşama 1 güvenlik kapısı)', () => {
    expect(() => loadEnv({ ...base, PROVIDER_MODE: 'live' })).toThrow(/PROVIDER_MODE/);
  });

  it('gerçek ödeme modunu reddeder', () => {
    expect(() => loadEnv({ ...base, PAYMENT_MODE: 'live' })).toThrow(/PAYMENT_MODE/);
  });

  it('üretimde varsayılan/zayıf sırları reddeder', () => {
    expect(() =>
      loadEnv({ ...base, NODE_ENV: 'production', PUBLIC_BASE_URL: 'https://api.example.com' }),
    ).toThrow(/JWT_SECRET: üretimde zorunlu/);
    const weak = {
      ...base,
      NODE_ENV: 'production',
      PUBLIC_BASE_URL: 'https://api.example.com',
      JWT_SECRET: 'dev_only_jwt_secret_DEGISTIR_uretimde_kullanma_0001',
      SANDBOX_WEBHOOK_SECRET: 'a'.repeat(40),
      PII_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
    };
    expect(() => loadEnv(weak)).toThrow(
      /JWT_SECRET: zayıf.*SANDBOX_WEBHOOK_SECRET: zayıf.*PII_ENCRYPTION_KEY: zayıf/,
    );
  });

  it('üretimde güçlü sırlarla açılır; geliştirmede yer tutucu kullanılır', () => {
    const strong = {
      ...base,
      NODE_ENV: 'production',
      PUBLIC_BASE_URL: 'https://api.example.com',
      JWT_SECRET: 'Qm9vay1MZXQtVXMtR28tVGhpcy1Jcy1SYW5kb20tMTIz',
      SANDBOX_WEBHOOK_SECRET: 'Zx81kP0q-Lm2nB7vC4xR9tY6uI3oE5wA',
      PII_ENCRYPTION_KEY: Buffer.from(
        Array.from({ length: 32 }, (_, i) => (i * 37 + 11) % 256),
      ).toString('base64'),
    };
    expect(loadEnv(strong).PAYMENT_MODE).toBe('sandbox');
    expect(loadEnv(base).JWT_SECRET).toMatch(/^dev_only/);
    expect(() => loadEnv({ ...base, PII_ENCRYPTION_KEY: 'kisa' })).toThrow(/PII_ENCRYPTION_KEY/);
  });
});
