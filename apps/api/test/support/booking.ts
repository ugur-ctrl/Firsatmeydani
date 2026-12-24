import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { FixedClock } from '../../src/common/clock';
import { ExpirySweeper } from '../../src/modules/booking/saga/expiry.sweeper';
import { OUTBOX_DRIVER, OutboxDriver } from '../../src/modules/booking/saga/outbox.processor';
import { PAYMENT_GATEWAY, SandboxPaymentGateway } from '../../src/modules/payment/sandbox-gateway';
import { signWebhook } from '../../src/modules/payment/webhook-signature';
import type { MockBehavior } from '../../src/modules/provider-adapters/mock/mock-base';
import type { InMemoryStore } from '../../src/modules/store/in-memory.store';
import { buildApp, testEnv } from './app';
import { mockSet, NOW } from './fixtures';

export const RETURN_URL = 'http://localhost:8081/odeme-sonucu';

export interface Harness {
  app: INestApplication;
  clock: FixedClock;
  mocks: ReturnType<typeof mockSet>;
  data: InMemoryStore;
  driver: OutboxDriver;
  gateway: SandboxPaymentGateway;
  sweeper: ExpirySweeper;
  http: () => ReturnType<typeof request>;
  close: () => Promise<void>;
}

export async function harness(
  opts: { env?: Record<string, string>; behavior?: Partial<MockBehavior>; timeoutMs?: number } = {},
): Promise<Harness> {
  const clock = new FixedClock(NOW);
  const mocks = mockSet(clock, opts.behavior);
  const { app, dataStore } = await buildApp({
    clock,
    adapters: Object.values(mocks),
    env: opts.env,
    policy: { timeoutMs: opts.timeoutMs ?? 2500, backoffBaseMs: 1, backoffMaxMs: 2 },
  });
  return {
    app,
    clock,
    mocks,
    data: dataStore,
    driver: app.get(OUTBOX_DRIVER),
    gateway: app.get(PAYMENT_GATEWAY),
    sweeper: app.get(ExpirySweeper),
    http: () => request(app.getHttpServer()),
    close: () => app.close(),
  };
}

export const FLIGHT_SEARCH = {
  origin: 'IST',
  destination: 'AYT',
  departureDate: '2027-01-15',
  passengers: { adults: 1 },
};

export async function flightOffer(h: Harness, providerId = 'mock-ucus-a'): Promise<string> {
  const res = await h.http().post('/v1/search/flights').send(FLIGHT_SEARCH).expect(200);
  const r = res.body.results.find(
    (x: { provider: { id: string } }) => x.provider.id === providerId,
  );
  if (!r) throw new Error(`${providerId} teklifi yok`);
  return r.offerId;
}

export const HOTEL_SEARCH = {
  regionCode: 'AYT',
  checkIn: '2027-01-20',
  checkOut: '2027-01-23',
  occupancy: { adults: 2, childAges: [] as number[] },
};

export async function hotelOffer(
  h: Harness,
  providerId = 'mock-otel-a',
  refundability = 'REFUNDABLE',
): Promise<string> {
  const res = await h.http().post('/v1/search/hotels').send(HOTEL_SEARCH).expect(200);
  for (const hotel of res.body.hotels) {
    const o = hotel.offers.find(
      (x: { provider: { id: string }; cancellation: { refundability: string } }) =>
        x.provider.id === providerId && x.cancellation.refundability === refundability,
    );
    if (o) return o.offerId;
  }
  throw new Error(`${providerId} otel teklifi yok`);
}

export const CONTACT = { email: 'ayse.yilmaz@example.com', phone: '+905551112233' };
export const TRAVELLER = {
  type: 'ADT',
  firstName: 'Ayşe',
  lastName: 'Yılmaz',
  birthDate: '1990-05-17',
  nationalId: '10000000146',
};
export const GUESTS = [
  { type: 'ADULT', firstName: 'Ayşe', lastName: 'Yılmaz' },
  { type: 'ADULT', firstName: 'Mehmet', lastName: 'Yılmaz' },
];

export function flightBooking(offerId: string) {
  return { offerId, travellers: [TRAVELLER], contact: CONTACT };
}

export function hotelBooking(offerId: string) {
  return { offerId, guests: GUESTS, contact: CONTACT };
}

export interface Auth {
  token?: string;
  guest?: string;
}

export function authHeaders(a: Auth): Record<string, string> {
  return {
    ...(a.token ? { Authorization: `Bearer ${a.token}` } : {}),
    ...(a.guest ? { 'X-Guest-Access-Token': a.guest } : {}),
  };
}

export async function register(h: Harness, email = `u${randomUUID().slice(0, 8)}@example.com`) {
  const res = await h
    .http()
    .post('/v1/auth/register')
    .send({
      email,
      password: 'cok-gizli-parola-1',
      fullName: 'Deneme Kullanıcı',
      kvkkConsent: true,
    })
    .expect(201);
  return res.body as { accessToken: string; refreshToken: string; user: { id: string } };
}

export function create(h: Harness, body: object, a: Auth = {}, key: string = randomUUID()) {
  return h.http().post('/v1/bookings').set(authHeaders(a)).set('Idempotency-Key', key).send(body);
}

export function getBooking(h: Harness, id: string, a: Auth) {
  return h.http().get(`/v1/bookings/${id}`).set(authHeaders(a));
}

export function paymentSession(
  h: Harness,
  id: string,
  a: Auth,
  key: string = randomUUID(),
  returnUrl = RETURN_URL,
) {
  return h
    .http()
    .post(`/v1/bookings/${id}/payment-session`)
    .set(authHeaders(a))
    .set('Idempotency-Key', key)
    .send({ returnUrl });
}

/** Sandbox checkout sayfasında bir sonuç düğmesine basar (imzalı webhook sunucuya iletilir). */
export function checkout(
  h: Harness,
  sessionId: string,
  outcome: 'success' | 'insufficient_funds' | 'declined' | '3ds_failed' | 'cancelled',
) {
  return h.http().post(`/v1/sandbox/checkout/${sessionId}`).type('form').send({ outcome });
}

export function webhook(
  h: Harness,
  event: Record<string, unknown>,
  opts: { secret?: string; t?: number; signature?: string } = {},
) {
  const raw = JSON.stringify(event);
  const t = opts.t ?? Math.floor(h.clock.now().getTime() / 1000);
  const sig = opts.signature ?? signWebhook(opts.secret ?? testEnv.SANDBOX_WEBHOOK_SECRET, raw, t);
  return h
    .http()
    .post('/v1/webhooks/payments/sandbox')
    .set('Content-Type', 'application/json')
    .set('X-Signature', sig)
    .send(raw);
}

export function statuses(timeline: { status: string }[]): string[] {
  return timeline.map((t) => t.status);
}
