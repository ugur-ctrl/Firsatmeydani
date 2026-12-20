/**
 * Gerçek PostgreSQL + Redis ile rezervasyon akışı: Prisma deposu, BullMQ işçileri (API sürecinde),
 * PII'nin veritabanında şifreli olduğu, CHECK kısıtları, iyimser kilit ve tekillik kuralları.
 * Önkoşul: `pnpm test:integration` (migration'ları uygular), PostgreSQL ve Redis ayakta.
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { CLOCK, FixedClock } from '../src/common/clock';
import {
  InMemoryRateLimiter,
  RATE_LIMITER,
  RedisRateLimiter,
} from '../src/common/security/rate-limiter';
import { loadEnv } from '../src/config/env';
import { PrismaService } from '../src/modules/catalog/prisma.service';
import {
  createRegistry,
  PROVIDER_REGISTRY,
} from '../src/modules/provider-adapters/provider-registry';
import { PrismaStore } from '../src/modules/store/prisma.store';
import { OptimisticLockError } from '../src/modules/store/store';
import { writeAudit } from '../src/modules/audit/audit';
import { bookingRow } from './support/rows';
import { mockSet, NOW } from './support/fixtures';
import { expectMatchesResponse } from './support/openapi';
import { CONTACT, FLIGHT_SEARCH, RETURN_URL, TRAVELLER } from './support/booking';

jest.setTimeout(30_000);

const env = loadEnv({
  ...process.env,
  NODE_ENV: 'test',
  MOCK_PROVIDER_PROFILE: 'fast',
  OUTBOX_TRANSPORT: 'bullmq',
  RUN_WORKERS_IN_API: 'true',
  OUTBOX_POLL_MS: '100',
});

describe('Rezervasyon (PostgreSQL + Redis + BullMQ)', () => {
  let app: INestApplication;
  let db: PrismaService;
  const clock = new FixedClock(NOW);
  const bookingIds: string[] = [];
  const userIds: string[] = [];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule.forRoot(env)] })
      .overrideProvider(CLOCK)
      .useValue(clock)
      .overrideProvider(PROVIDER_REGISTRY)
      .useValue(createRegistry(Object.values(mockSet(clock))))
      // Redis sınırlayıcısı ayrıca aşağıda doğrudan test edilir; akış testlerinde tekrar çalıştırmalar 429'a takılmasın.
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
    if (bookingIds.length) {
      const where = { bookingId: { in: bookingIds } };
      await db.bookingTransition.deleteMany({ where });
      await db.refund.deleteMany({ where });
      await db.payment.deleteMany({ where });
      await db.paymentSession.deleteMany({ where });
      await db.cancellationRequest.deleteMany({ where });
      await db.notification.deleteMany({ where });
      await db.outboxEvent.deleteMany({ where: { aggregateId: { in: bookingIds } } });
      // Denetim kaydı yalnız saklama (retention) bayrağıyla silinebilir.
      await db.$transaction([
        db.$executeRawUnsafe(`SELECT set_config('firsatmeydani.audit_retention', 'on', true)`),
        db.auditEvent.deleteMany({ where: { entityId: { in: [...bookingIds, ...userIds] } } }),
      ]);
      await db.booking.deleteMany({ where: { id: { in: bookingIds } } });
    }
    if (userIds.length) {
      await db.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      await db.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await db.$disconnect();
  });

  async function waitFor(
    id: string,
    auth: string,
    status: string,
  ): Promise<Record<string, unknown>> {
    for (let i = 0; i < 100; i++) {
      const b = (await http().get(`/v1/bookings/${id}`).set('Authorization', auth).expect(200))
        .body;
      if (b.status === status) return b;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`${id} ${status} durumuna ulaşmadı`);
  }

  it('uçtan uca: kayıt → rezervasyon → sandbox ödeme → BullMQ saga → FULFILLED; PII şifreli', async () => {
    const email = `itest_${randomUUID().slice(0, 8)}@example.com`;
    const reg = await http()
      .post('/v1/auth/register')
      .send({
        email,
        password: 'cok-gizli-parola-1',
        fullName: 'Entegrasyon Testçisi',
        phone: '+905559998877',
        kvkkConsent: true,
      })
      .expect(201);
    userIds.push(reg.body.user.id);
    const auth = `Bearer ${reg.body.accessToken}`;
    const search = await http().post('/v1/search/flights').send(FLIGHT_SEARCH).expect(200);
    const offerId = search.body.results.find(
      (r: { provider: { id: string } }) => r.provider.id === 'mock-ucus-a',
    ).offerId;
    const key = randomUUID();
    const body = { offerId, travellers: [TRAVELLER], contact: CONTACT };
    const created = await http()
      .post('/v1/bookings')
      .set('Authorization', auth)
      .set('Idempotency-Key', key)
      .send(body)
      .expect(201);
    bookingIds.push(created.body.id);
    expectMatchesResponse('post', '/bookings', 201, created.body);
    const replay = await http()
      .post('/v1/bookings')
      .set('Authorization', auth)
      .set('Idempotency-Key', key)
      .send(body)
      .expect(200);
    expect(replay.body.id).toBe(created.body.id);

    const ps = await http()
      .post(`/v1/bookings/${created.body.id}/payment-session`)
      .set('Authorization', auth)
      .set('Idempotency-Key', randomUUID())
      .send({ returnUrl: RETURN_URL })
      .expect(201);
    await http()
      .post(`/v1/sandbox/checkout/${ps.body.id}`)
      .type('form')
      .send({ outcome: 'success' })
      .expect(303);

    const done = await waitFor(created.body.id, auth, 'FULFILLED');
    expect(done).toMatchObject({ isConfirmed: true, paymentStatus: 'CAPTURED' });

    // PII veritabanında düz metin olarak bulunmaz.
    const [row] = await db.$queryRawUnsafe<{ pii_cipher: string; pii_key_version: number }[]>(
      'SELECT pii_cipher, pii_key_version FROM booking WHERE id = $1',
      created.body.id,
    );
    expect(row.pii_key_version).toBe(env.PII_KEY_VERSION);
    expect(row.pii_cipher).toMatch(/^v\d+\./);
    for (const plain of [
      'Ayşe',
      'Yılmaz',
      '1990-05-17',
      '10000000146',
      '5551112233',
      'ayse.yilmaz',
    ]) {
      expect(row.pii_cipher).not.toContain(plain);
    }
    const [u] = await db.$queryRawUnsafe<{ pii_cipher: string; password_hash: string }[]>(
      'SELECT pii_cipher, password_hash FROM app_user WHERE id = $1',
      reg.body.user.id,
    );
    expect(u.pii_cipher).not.toMatch(/Entegrasyon|5559998877/);
    expect(u.password_hash).toMatch(/^\$argon2id\$/);
    const notes = await db.notification.findMany({ where: { bookingId: created.body.id } });
    expect(notes.map((n) => n.template).sort()).toEqual(['BOOKING_CONFIRMED', 'E_TICKET_ISSUED']);
    expect(notes.every((n) => n.mock && !n.bodyCipher.includes('ayse'))).toBe(true);
    const idem = await db.idempotencyRecord.findMany({ where: { key } });
    expect(idem[0].responseCipher).not.toContain(created.body.id);
    const transitions = await db.bookingTransition.count({ where: { bookingId: created.body.id } });
    const audits = await db.auditEvent.count({
      where: { entityId: created.body.id, action: 'BOOKING_STATUS_CHANGED' },
    });
    expect(audits).toBe(transitions - 1); // ilk DRAFT kaydı BOOKING_CREATED olarak denetlenir
    const outbox = await db.outboxEvent.findMany({ where: { aggregateId: created.body.id } });
    expect(outbox.every((e) => e.status === 'DONE')).toBe(true);
  });

  it('CHECK kısıtı: PNR olmadan CONFIRMED yazılamaz; iyimser kilit ve webhook tekilliği', async () => {
    const store = new PrismaStore(db);
    const id = `bk_itest${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    bookingIds.push(id);
    await store.tx((r) => r.insertBooking(bookingRow(id)));
    await expect(
      db.$executeRawUnsafe(`UPDATE booking SET status = 'CONFIRMED' WHERE id = $1`, id),
    ).rejects.toThrow(/booking_confirmed_requires_reference_chk/);

    const stale = (await store.tx((r) => r.findBooking(id)))!;
    await store.tx((r) => r.updateBooking(id, stale.version, { status: 'REPRICING' }));
    await expect(
      store.tx((r) => r.updateBooking(id, stale.version, { status: 'FAILED' })),
    ).rejects.toBeInstanceOf(OptimisticLockError);

    const eventId = `evt_itest_${randomUUID()}`;
    const ev = {
      id: `wh_${randomUUID().slice(0, 20)}`,
      provider: 'sandbox',
      eventId,
      type: 't',
      payloadHash: 'x'.repeat(64),
      result: null,
      receivedAt: new Date(),
    };
    expect(await store.tx((r) => r.tryInsertWebhookEvent(ev))).toBe(true);
    // Aynı transaction içinde tekrar: istisna yok, transaction bozulmaz.
    expect(
      await store.tx(async (r) => {
        const again = await r.tryInsertWebhookEvent({
          ...ev,
          id: `wh_${randomUUID().slice(0, 20)}`,
        });
        await r.findBooking(id);
        return again;
      }),
    ).toBe(false);
    await db.webhookEvent.deleteMany({ where: { eventId } });
  });

  it('denetim kaydı değiştirilemez: UPDATE/DELETE tetikleyiciyle reddedilir; dört göz CHECK kısıtı', async () => {
    const store = new PrismaStore(db);
    const entityId = `bk_itestaudit${randomUUID().replace(/-/g, '').slice(0, 12)}`;
    bookingIds.push(entityId);
    await store.tx((r) =>
      writeAudit(r, new Date(), { type: 'SYSTEM', id: 'itest' }, 'ITEST_EVENT', {
        type: 'booking',
        id: entityId,
      }),
    );
    await expect(
      db.$executeRawUnsafe(`UPDATE audit_event SET action = 'X' WHERE entity_id = $1`, entityId),
    ).rejects.toThrow(/değiştirilemez/);
    await expect(
      db.$executeRawUnsafe(`DELETE FROM audit_event WHERE entity_id = $1`, entityId),
    ).rejects.toThrow(/değiştirilemez/);
    expect(await db.auditEvent.count({ where: { entityId } })).toBe(1);

    const id = `bk_itest${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    bookingIds.push(id);
    await store.tx((r) => r.insertBooking(bookingRow(id)));
    await expect(
      db.$executeRawUnsafe(
        `INSERT INTO refund (id, booking_id, payment_id, amount_minor, currency, status, reason, requested_by, decided_by, created_at, updated_at)
         VALUES ($1, $2, 'pay_x', 100, 'TRY', 'PENDING', 'GOODWILL', 'usr_a', 'usr_a', now(), now())`,
        `rf_itest${randomUUID().slice(0, 8)}`,
        id,
      ),
    ).rejects.toThrow(/refund_four_eyes_chk/);
  });

  it('Redis rate limiter pencere sayacı', async () => {
    const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 1 });
    try {
      const rl = new RedisRateLimiter(redis);
      const k = `itest:${randomUUID()}`;
      expect((await rl.hit(k, 2, 5)).allowed).toBe(true);
      expect((await rl.hit(k, 2, 5)).allowed).toBe(true);
      const third = await rl.hit(k, 2, 5);
      expect(third.allowed).toBe(false);
      expect(third.retryAfterSec).toBeGreaterThan(0);
    } finally {
      redis.disconnect();
    }
  });
});
