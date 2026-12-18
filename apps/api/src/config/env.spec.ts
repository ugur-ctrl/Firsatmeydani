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
});
