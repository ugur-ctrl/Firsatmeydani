import { HealthService } from './health.service';

const okPg = { query: jest.fn().mockResolvedValue({}), end: jest.fn() };
const okRedis = { ping: jest.fn().mockResolvedValue('PONG'), quit: jest.fn() };

describe('HealthService', () => {
  it('bağımlılıklar ayaktaysa ok döner', async () => {
    const r = await new HealthService(okPg as never, okRedis as never).check();
    expect(r.status).toBe('ok');
    expect(r.checks).toEqual({ database: 'up', redis: 'up' });
    expect(r.providerMode).toBe('mock');
    expect(r.paymentMode).toBe('sandbox');
  });

  it('veritabanı hatasında degraded döner', async () => {
    const pg = { query: jest.fn().mockRejectedValue(new Error('x')), end: jest.fn() };
    const r = await new HealthService(pg as never, okRedis as never).check();
    expect(r.status).toBe('degraded');
    expect(r.checks.database).toBe('down');
  });

  it('asılı kalan bağımlılığı zaman aşımıyla down sayar', async () => {
    const redis = { ping: jest.fn(() => new Promise(() => undefined)), quit: jest.fn() };
    const r = await new HealthService(okPg as never, redis as never).check();
    expect(r.checks.redis).toBe('down');
  }, 5000);
});
