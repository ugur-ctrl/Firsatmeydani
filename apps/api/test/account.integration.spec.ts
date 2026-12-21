/**
 * Aşama 6a, gerçek PostgreSQL + Redis: parola sıfırlama (outbox → BullMQ → mock bildirim) sonrası eski
 * yenileme jetonu reddedilir; jeton tek kullanımlık.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { InMemoryRateLimiter, RATE_LIMITER } from '../src/common/security/rate-limiter';
import { loadEnv } from '../src/config/env';
import { PrismaService } from '../src/modules/catalog/prisma.service';
import { NotificationService } from '../src/modules/notifications/notification.service';
import type { NotificationRow } from '../src/modules/store/store.types';

jest.setTimeout(30_000);

const env = loadEnv({
  ...process.env,
  NODE_ENV: 'test',
  MOCK_PROVIDER_PROFILE: 'fast',
  OUTBOX_TRANSPORT: 'bullmq',
  RUN_WORKERS_IN_API: 'true',
  OUTBOX_POLL_MS: '100',
  QUEUE_PREFIX: `itest-${randomUUID().slice(0, 8)}`,
  RECONCILIATION_CRON: '',
});

const PASSWORD = 'cok-gizli-parola-1';
const NEW_PASSWORD = 'mavi-bisiklet-yagmur-7';

describe('Parola sıfırlama (PostgreSQL + Redis + BullMQ)', () => {
  let app: INestApplication;
  let db: PrismaService;
  const userIds: string[] = [];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule.forRoot(env)] })
      .overrideProvider(RATE_LIMITER)
      .useValue(new InMemoryRateLimiter())
      .compile();
    app = mod.createNestApplication({ logger: ['error'], rawBody: true });
    configureApp(app, env);
    await app.init();
    db = new PrismaService(env.DATABASE_URL);
  });

  afterAll(async () => {
    await app?.close();
    if (userIds.length) {
      await db.notification.deleteMany({ where: { userId: { in: userIds } } });
      await db.outboxEvent.deleteMany({ where: { aggregateId: { in: userIds } } });
      await db.$transaction([
        db.$executeRawUnsafe(`SELECT set_config('firsatmeydani.audit_retention', 'on', true)`),
        db.auditEvent.deleteMany({ where: { entityId: { in: userIds } } }),
      ]);
      await db.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      // password_reset_token kullanıcıyla birlikte silinir (ON DELETE CASCADE).
      await db.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await db.$disconnect();
  });

  async function waitForNotification(userId: string, template: string): Promise<NotificationRow> {
    for (let i = 0; i < 100; i++) {
      const n = await db.notification.findFirst({
        where: { userId, template },
        orderBy: { createdAt: 'desc' },
      });
      if (n) return n as NotificationRow;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`${template} bildirimi oluşmadı`);
  }

  it('sıfırlama sonrası eski yenileme jetonu reddedilir; jeton tek kullanımlık', async () => {
    const email = `itest-${randomUUID().slice(0, 8)}@example.com`;
    const reg = await http()
      .post('/v1/auth/register')
      .send({ email, password: PASSWORD, fullName: 'Entegrasyon Deneme', kvkkConsent: true })
      .expect(201);
    const userId = reg.body.user.id as string;
    userIds.push(userId);

    await http().post('/v1/auth/password-reset/request').send({ email }).expect(202);
    const row = await db.passwordResetToken.findFirstOrThrow({ where: { userId } });
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    const n = await waitForNotification(userId, 'PASSWORD_RESET');
    const body = app.get(NotificationService).readBody(n).body;
    const token = decodeURIComponent(/#token=(pr_[A-Za-z0-9_-]{43})/.exec(body)![1]);

    // Eşzamanlı iki onay: yalnız biri geçer (koşullu tüketim).
    const results = await Promise.all(
      [0, 1].map(() =>
        http().post('/v1/auth/password-reset/confirm').send({ token, password: NEW_PASSWORD }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([204, 400]);

    await http().post('/v1/auth/refresh').send({ refreshToken: reg.body.refreshToken }).expect(401);
    await http().post('/v1/auth/login').send({ email, password: PASSWORD }).expect(401);
    await http().post('/v1/auth/login').send({ email, password: NEW_PASSWORD }).expect(200);
  });
});
