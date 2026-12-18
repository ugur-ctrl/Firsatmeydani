import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { FixedClock } from '../src/common/clock';
import { buildApp } from './support/app';

async function build(dbUp: boolean): Promise<INestApplication> {
  return (await buildApp({ clock: new FixedClock(new Date()), dbUp })).app;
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
