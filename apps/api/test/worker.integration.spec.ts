/**
 * Ayrı işçi süreci (gerçek PostgreSQL + Redis): API `RUN_WORKERS_IN_API=false` ile yalnız outbox'a yazar,
 * saga adımlarını ayrı başlatılan `src/worker.ts` süreci işler. Süreç PID ile durdurulur.
 * Kuyruk öneki teste özeldir; aynı Redis'i kullanan diğer süreçlerle karışmaz.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ChildProcess, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { InMemoryRateLimiter, RATE_LIMITER } from '../src/common/security/rate-limiter';
import { loadEnv } from '../src/config/env';
import { OUTBOX_DRIVER, PassiveOutboxDriver } from '../src/modules/booking/saga/outbox.processor';
import { PrismaService } from '../src/modules/catalog/prisma.service';
import { CONTACT, FLIGHT_SEARCH, RETURN_URL, TRAVELLER } from './support/booking';

jest.setTimeout(90_000);

const PREFIX = `itest-${randomUUID().slice(0, 8)}`;
const OVERRIDES = {
  NODE_ENV: 'test',
  MOCK_PROVIDER_PROFILE: 'fast',
  OUTBOX_TRANSPORT: 'bullmq',
  RUN_WORKERS_IN_API: 'false',
  QUEUE_PREFIX: PREFIX,
  OUTBOX_POLL_MS: '100',
  LOG_LEVEL: 'warn',
  // Zamanlanmış mutabakat yalnız kendi testinde açılır.
  RECONCILIATION_CRON: '',
};
const env = loadEnv({ ...process.env, ...OVERRIDES });

function startWorker(): ChildProcess {
  const tsNode = require.resolve('ts-node/register/transpile-only', {
    paths: [dirname(require.resolve('ts-node-dev'))],
  });
  const child = spawn(process.execPath, ['-r', tsNode, 'src/worker.ts'], {
    cwd: join(__dirname, '..'),
    env: { ...process.env, ...OVERRIDES, OTEL_EXPORTER_OTLP_ENDPOINT: '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stderr?.on('data', (d: Buffer) => process.stderr.write(`[worker] ${d.toString()}`));
  return child;
}

async function stopWorker(child: ChildProcess): Promise<number | null> {
  if (child.exitCode !== null) return child.exitCode;
  const exited = new Promise<number | null>((resolve) =>
    child.once('exit', (code) => resolve(code)),
  );
  process.kill(child.pid!, 'SIGTERM');
  const timer = setTimeout(
    () => child.pid && child.exitCode === null && process.kill(child.pid, 'SIGKILL'),
    10_000,
  );
  const code = await exited;
  clearTimeout(timer);
  return code;
}

describe('Ayrı işçi süreci (BullMQ)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let worker: ChildProcess | null = null;
  const bookingIds: string[] = [];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule.forRoot(env, 'api')] })
      .overrideProvider(RATE_LIMITER)
      .useValue(new InMemoryRateLimiter())
      .compile();
    app = mod.createNestApplication({ logger: ['error'], rawBody: true });
    configureApp(app, env);
    await app.init();
    db = new PrismaService(env.DATABASE_URL);
  });

  afterAll(async () => {
    if (worker) await stopWorker(worker);
    await app?.close();
    if (bookingIds.length) {
      const where = { bookingId: { in: bookingIds } };
      await db.bookingTransition.deleteMany({ where });
      await db.refund.deleteMany({ where });
      await db.payment.deleteMany({ where });
      await db.paymentSession.deleteMany({ where });
      await db.notification.deleteMany({ where });
      await db.outboxEvent.deleteMany({ where: { aggregateId: { in: bookingIds } } });
      await db.$transaction([
        db.$executeRawUnsafe(`SELECT set_config('firsatmeydani.audit_retention', 'on', true)`),
        db.auditEvent.deleteMany({ where: { entityId: { in: bookingIds } } }),
      ]);
      await db.booking.deleteMany({ where: { id: { in: bookingIds } } });
    }
    await db.$disconnect();
  });

  async function status(id: string, guest: string): Promise<string> {
    const b = await http().get(`/v1/bookings/${id}`).set('X-Guest-Access-Token', guest).expect(200);
    return b.body.status as string;
  }

  it("API işçisiz yalnız outbox yazar; ayrı işçi süreci sagayı FULFILLED'a taşır", async () => {
    expect(app.get(OUTBOX_DRIVER)).toBeInstanceOf(PassiveOutboxDriver);
    const search = await http().post('/v1/search/flights').send(FLIGHT_SEARCH).expect(200);
    const offerId = search.body.results.find(
      (r: { provider: { id: string } }) => r.provider.id === 'mock-ucus-a',
    ).offerId;
    const created = await http()
      .post('/v1/bookings')
      .set('Idempotency-Key', randomUUID())
      .send({ offerId, travellers: [TRAVELLER], contact: CONTACT })
      .expect(201);
    const id = created.body.id as string;
    const guest = created.body.guestAccessToken as string;
    bookingIds.push(id);
    const ps = await http()
      .post(`/v1/bookings/${id}/payment-session`)
      .set('X-Guest-Access-Token', guest)
      .set('Idempotency-Key', randomUUID())
      .send({ returnUrl: RETURN_URL })
      .expect(201);
    await http()
      .post(`/v1/sandbox/checkout/${ps.body.id}`)
      .type('form')
      .send({ outcome: 'success' })
      .expect(303);

    // İşçi yokken saga ilerlemez.
    await new Promise((r) => setTimeout(r, 800));
    expect(await status(id, guest)).toBe('BOOKING_PENDING');
    const pending = await db.outboxEvent.findMany({ where: { aggregateId: id } });
    expect(pending.some((e) => e.status === 'PENDING')).toBe(true);

    worker = startWorker();
    let s = '';
    for (let i = 0; i < 600 && s !== 'FULFILLED'; i++) {
      await new Promise((r) => setTimeout(r, 100));
      s = await status(id, guest);
      if (worker.exitCode !== null) throw new Error(`işçi süreci erken çıktı (${worker.exitCode})`);
    }
    expect(s).toBe('FULFILLED');
    const outbox = await db.outboxEvent.findMany({ where: { aggregateId: id } });
    expect(outbox.every((e) => e.status === 'DONE')).toBe(true);

    const code = await stopWorker(worker);
    worker = null;
    expect(code === 0 || code === null).toBe(true);
  });
});
