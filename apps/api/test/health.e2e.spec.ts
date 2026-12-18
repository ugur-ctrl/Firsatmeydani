import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { loadEnv } from '../src/config/env';
import { PG_POOL, REDIS } from '../src/health/health.service';

const env = loadEnv({
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
});

async function build(dbUp: boolean): Promise<INestApplication> {
  const mod = await Test.createTestingModule({ imports: [AppModule.forRoot(env)] })
    .overrideProvider(PG_POOL)
    .useValue({
      query: dbUp
        ? jest.fn().mockResolvedValue({})
        : jest.fn().mockRejectedValue(new Error('down')),
      end: jest.fn(),
    })
    .overrideProvider(REDIS)
    .useValue({ ping: jest.fn().mockResolvedValue('PONG'), quit: jest.fn() })
    .compile();
  const app = mod.createNestApplication();
  configureApp(app, env);
  await app.init();
  return app;
}

describe('GET /v1/health (e2e, mock bağımlılık)', () => {
  let app: INestApplication;
  afterEach(async () => app?.close());

  it('live 200 döner', async () => {
    app = await build(true);
    await request(app.getHttpServer()).get('/v1/health/live').expect(200, { status: 'ok' });
  });

  it('ready bağımlılıklar ayaktayken 200 döner', async () => {
    app = await build(true);
    const res = await request(app.getHttpServer()).get('/v1/health/ready').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('ready veritabanı yokken 503 döner', async () => {
    app = await build(false);
    const res = await request(app.getHttpServer()).get('/v1/health/ready').expect(503);
    expect(res.body.checks.database).toBe('down');
  });

  it('güvenlik başlıkları uygulanır, X-Powered-By gizlenir', async () => {
    app = await build(true);
    const res = await request(app.getHttpServer()).get('/v1/health/live');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
