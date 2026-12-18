/**
 * Gerçek PostgreSQL + Redis'e bağlanır. Yerelde `pnpm infra:up` ile, CI'da service container ile çalışır.
 * Çalıştırma: pnpm test:integration (DATABASE_URL ve REDIS_URL tanımlı olmalı).
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { loadEnv } from '../src/config/env';

describe('Altyapı entegrasyonu', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const env = loadEnv();
    const mod = await Test.createTestingModule({ imports: [AppModule.forRoot(env)] }).compile();
    app = mod.createNestApplication();
    configureApp(app, env);
    await app.init();
  });
  afterAll(async () => app?.close());

  it('PostgreSQL ve Redis erişilebilir', async () => {
    // Orkestratör readiness probe'ları gibi: bağlantılar kurulurken kısa süre yeniden dene.
    let res = await request(app.getHttpServer()).get('/v1/health/ready');
    for (let i = 0; i < 20 && res.status !== 200; i++) {
      await new Promise((r) => setTimeout(r, 250));
      res = await request(app.getHttpServer()).get('/v1/health/ready');
    }
    expect(res.body.checks).toEqual({ database: 'up', redis: 'up' });
    expect(res.status).toBe(200);
  });
});
