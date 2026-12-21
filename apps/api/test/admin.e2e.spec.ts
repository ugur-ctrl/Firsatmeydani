/**
 * Backoffice API (e2e, Docker'sız): RBAC matrisi (her rol × her uç), MFA zorunluluğu, personel çözümleri,
 * dört göz iade onayı, PII maskeleme, talep kararları, mutabakat ve denetim kaydı. Yanıtlar sözleşmeyle doğrulanır.
 */
import { randomUUID } from 'node:crypto';
import { ADMIN_ROLES, AdminController } from '../src/modules/admin/admin.controller';
import {
  authHeaders,
  checkout,
  create,
  flightBooking,
  flightOffer,
  getBooking,
  harness,
  Harness,
  hotelBooking,
  hotelOffer,
  paymentSession,
  register,
} from './support/booking';
import { expectMatchesRequest, expectMatchesResponse } from './support/openapi';
import { bearer, staffSession, StaffSession } from './support/staff';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Role = 'SUPPORT' | 'OPERATIONS' | 'FINANCE' | 'ADMIN';
const STAFF_ROLES: Role[] = ['SUPPORT', 'OPERATIONS', 'FINANCE', 'ADMIN'];
const NO_BOOKING = 'bk_0000000000000000';
const NO_STAFF = 'usr_0000000000000000';
const REASON = 'Sağlayıcı çağrı merkezinden doğrulandı, kayıt no 4411.';

interface Call {
  key: keyof typeof ADMIN_ROLES;
  handler: string;
  method: 'get' | 'post';
  path: string;
  url: string;
  body?: object;
}

const CALLS: Call[] = [
  {
    key: 'listStaffSessions',
    handler: 'listStaffSessions',
    method: 'get',
    path: '/admin/staff/{userId}/sessions',
    url: `/v1/admin/staff/${NO_STAFF}/sessions`,
  },
  {
    key: 'revokeStaffSessions',
    handler: 'revokeStaffSessions',
    method: 'post',
    path: '/admin/staff/{userId}/sessions/revoke',
    url: `/v1/admin/staff/${NO_STAFF}/sessions/revoke`,
    body: { reason: REASON },
  },
  {
    key: 'searchBookings',
    handler: 'searchBookings',
    method: 'get',
    path: '/admin/bookings',
    url: '/v1/admin/bookings',
  },
  {
    key: 'getBooking',
    handler: 'getBooking',
    method: 'get',
    path: '/admin/bookings/{bookingId}',
    url: `/v1/admin/bookings/${NO_BOOKING}`,
  },
  {
    key: 'manualReview',
    handler: 'manualReview',
    method: 'get',
    path: '/admin/manual-review',
    url: '/v1/admin/manual-review',
  },
  {
    key: 'resolveBooking',
    handler: 'resolve',
    method: 'post',
    path: '/admin/bookings/{bookingId}/resolution',
    url: `/v1/admin/bookings/${NO_BOOKING}/resolution`,
    body: { toStatus: 'FAILED', reason: REASON },
  },
  {
    key: 'listRefunds',
    handler: 'listRefunds',
    method: 'get',
    path: '/admin/refunds',
    url: '/v1/admin/refunds',
  },
  {
    key: 'requestRefund',
    handler: 'requestRefund',
    method: 'post',
    path: '/admin/bookings/{bookingId}/refunds',
    url: `/v1/admin/bookings/${NO_BOOKING}/refunds`,
    body: { amount: { amountMinor: 100, currency: 'TRY' }, reasonCode: 'GOODWILL', note: REASON },
  },
  {
    key: 'approveRefund',
    handler: 'approveRefund',
    method: 'post',
    path: '/admin/refunds/{refundId}/approve',
    url: '/v1/admin/refunds/rf_yok/approve',
    body: { note: REASON },
  },
  {
    key: 'rejectRefund',
    handler: 'rejectRefund',
    method: 'post',
    path: '/admin/refunds/{refundId}/reject',
    url: '/v1/admin/refunds/rf_yok/reject',
    body: { note: REASON },
  },
  {
    key: 'listCancellationRequests',
    handler: 'listCancellationRequests',
    method: 'get',
    path: '/admin/cancellation-requests',
    url: '/v1/admin/cancellation-requests',
  },
  {
    key: 'decideCancellationRequest',
    handler: 'decideCancellationRequest',
    method: 'post',
    path: '/admin/cancellation-requests/{requestId}/decision',
    url: '/v1/admin/cancellation-requests/cr_yok/decision',
    body: { decision: 'APPROVE', note: REASON },
  },
  {
    key: 'providers',
    handler: 'providers',
    method: 'get',
    path: '/admin/providers',
    url: '/v1/admin/providers',
  },
  {
    key: 'reconciliation',
    handler: 'reconcile',
    method: 'get',
    path: '/admin/reconciliation',
    url: '/v1/admin/reconciliation?from=2026-12-01T00:00:00Z&to=2026-12-31T00:00:00Z',
  },
  {
    key: 'auditEvents',
    handler: 'auditEvents',
    method: 'get',
    path: '/admin/audit-events',
    url: '/v1/admin/audit-events',
  },
];

function send(h: Harness, c: Call, token?: string) {
  const req =
    c.method === 'get'
      ? h.http().get(c.url)
      : h
          .http()
          .post(c.url)
          .send(c.body ?? {});
  return token ? req.set(bearer(token)) : req;
}

async function bookAndPay(h: Harness, hotel = false) {
  const body = hotel ? hotelBooking(await hotelOffer(h)) : flightBooking(await flightOffer(h));
  const res = await create(h, body).expect(201);
  const auth = { guest: res.body.guestAccessToken as string };
  const ps = await paymentSession(h, res.body.id, auth).expect(201);
  await checkout(h, ps.body.id, 'success').expect(303);
  return { booking: res.body as Json, auth };
}

/** Sağlayıcı book zaman aşımı → REQUIRES_MANUAL_REVIEW (provizyon duruyor). */
async function manualReviewBooking(h: Harness) {
  const { booking, auth } = await bookAndPay(h);
  h.mocks.ucusA.setBehavior({ forced: { hang: true } });
  await h.driver.drain();
  h.mocks.ucusA.setBehavior({ forced: { hang: false } });
  const b = (await getBooking(h, booking.id, auth).expect(200)).body;
  expect(b.status).toBe('REQUIRES_MANUAL_REVIEW');
  return { booking: b as Json, auth };
}

describe('Backoffice API (e2e)', () => {
  let h: Harness;
  afterEach(async () => h?.close());

  describe('RBAC matrisi', () => {
    it('matris denetleyicideki tüm uçları kapsar', () => {
      const proto = AdminController.prototype as unknown as Record<string, unknown>;
      const routed = Object.getOwnPropertyNames(proto).filter(
        (m) => m !== 'constructor' && Reflect.getMetadata('path', proto[m] as object) !== undefined,
      );
      expect(routed.sort()).toEqual(CALLS.map((c) => c.handler).sort());
      expect(Object.keys(ADMIN_ROLES).sort()).toEqual(CALLS.map((c) => c.key).sort());
    });

    it('her rol × her uç: yetkisiz rol 403 FORBIDDEN, yetkili rol geçer; kimliksiz 401; müşteri 403', async () => {
      h = await harness();
      const sessions = {} as Record<Role, StaffSession>;
      for (const role of STAFF_ROLES) sessions[role] = await staffSession(h, [role]);
      const customer = await register(h);
      for (const c of CALLS) {
        await send(h, c).expect(401);
        const cust = await send(h, c, customer.accessToken).expect(403);
        expect(cust.body.code).toBe('FORBIDDEN');
        for (const role of STAFF_ROLES) {
          const res = await send(h, c, sessions[role].token);
          const allowed = (ADMIN_ROLES[c.key] as readonly string[]).includes(role);
          if (allowed) {
            expect([200, 201, 404]).toContain(res.status);
            expectMatchesResponse(c.method, c.path, res.status, res.body);
          } else {
            expect({ call: c.key, role, status: res.status, code: res.body.code }).toEqual({
              call: c.key,
              role,
              status: 403,
              code: 'FORBIDDEN',
            });
            expectMatchesResponse(c.method, c.path, 403, res.body);
          }
        }
      }
      const denied = h.data.tables.audit.filter((a) => a.action === 'ADMIN_ACCESS_DENIED');
      expect(denied.length).toBeGreaterThan(0);
      expect(denied.every((a) => (a.data as Json).reason === 'ROLE')).toBe(true);
    });

    it('MFA ile doğrulanmamış personel oturumu hiçbir admin ucuna erişemez (403 MFA_REQUIRED)', async () => {
      h = await harness();
      const admin = await staffSession(h, ['ADMIN'], { mfa: false });
      for (const c of CALLS) {
        const res = await send(h, c, admin.token).expect(403);
        expect(res.body.code).toBe('MFA_REQUIRED');
      }
      const denied = h.data.tables.audit.filter((a) => a.action === 'ADMIN_ACCESS_DENIED');
      expect(denied).toHaveLength(CALLS.length);
      expect(denied.every((a) => (a.data as Json).reason === 'MFA')).toBe(true);
    });

    it('devre dışı bırakılan personelin jetonu geçersiz olur (401)', async () => {
      h = await harness();
      const admin = await staffSession(h, ['ADMIN']);
      await h.http().get('/v1/admin/providers').set(bearer(admin.token)).expect(200);
      await h.data.tx((r) => r.updateUser(admin.userId, { disabledAt: h.clock.now() }));
      await h.http().get('/v1/admin/providers').set(bearer(admin.token)).expect(401);
    });

    it('rolü geri alınan personel anında 403 alır (rol her istekte veritabanından okunur)', async () => {
      h = await harness();
      const fin = await staffSession(h, ['FINANCE']);
      await h.http().get('/v1/admin/refunds').set(bearer(fin.token)).expect(200);
      await h.data.tx((r) => r.updateUser(fin.userId, { roles: ['SUPPORT'] }));
      await h.http().get('/v1/admin/refunds').set(bearer(fin.token)).expect(403);
    });
  });

  describe('manuel inceleme ve personel çözümü', () => {
    it('gerekçesiz çözüm reddedilir; gerekçeli CONFIRMED → tahsilat → FULFILLED; audit yazılır', async () => {
      h = await harness({ timeoutMs: 30 });
      const { booking, auth } = await manualReviewBooking(h);
      const ops = await staffSession(h, ['OPERATIONS']);
      const support = await staffSession(h, ['SUPPORT']);

      const queue = await h
        .http()
        .get('/v1/admin/manual-review')
        .set(bearer(support.token))
        .expect(200);
      expectMatchesResponse('get', '/admin/manual-review', 200, queue.body);
      expect(queue.body.items).toHaveLength(1);
      expect(queue.body.items[0].booking.id).toBe(booking.id);
      expect(queue.body.items[0].allowedResolutions).toEqual(
        expect.arrayContaining(['CONFIRMED', 'VOID_OR_REFUND_PENDING']),
      );

      const url = `/v1/admin/bookings/${booking.id}/resolution`;
      const noReason = await h
        .http()
        .post(url)
        .set(bearer(ops.token))
        .send({ toStatus: 'CONFIRMED' })
        .expect(422);
      expectMatchesResponse('post', '/admin/bookings/{bookingId}/resolution', 422, noReason.body);
      await h
        .http()
        .post(url)
        .set(bearer(ops.token))
        .send({ toStatus: 'CONFIRMED', reason: 'kısa' })
        .expect(422);
      const noRef = await h
        .http()
        .post(url)
        .set(bearer(ops.token))
        .send({ toStatus: 'CONFIRMED', reason: REASON })
        .expect(422);
      expect(noRef.body.errors[0].path).toBe('providerReference');
      // Destek rolü çözüm yapamaz.
      await h
        .http()
        .post(url)
        .set(bearer(support.token))
        .send({ toStatus: 'FAILED', reason: REASON })
        .expect(403);
      // Para tutulurken kapatma yasak.
      const held = await h
        .http()
        .post(url)
        .set(bearer(ops.token))
        .send({ toStatus: 'FAILED', reason: REASON })
        .expect(409);
      expect(held.body.code).toBe('MONEY_STILL_HELD');
      // Sürüm uyuşmazlığı.
      const stale = await h
        .http()
        .post(url)
        .set(bearer(ops.token))
        .send({
          toStatus: 'CONFIRMED',
          reason: REASON,
          providerReference: 'MOCK-ABC123',
          expectedVersion: 0,
        })
        .expect(409);
      expect(stale.body.code).toBe('BOOKING_VERSION_CONFLICT');
      expect(h.data.tables.audit.filter((a) => a.action === 'STAFF_RESOLUTION')).toHaveLength(0);
      expect((await getBooking(h, booking.id, auth)).body.status).toBe('REQUIRES_MANUAL_REVIEW');

      const body = {
        toStatus: 'CONFIRMED',
        reason: `${REASON} Müşteri e-postası ayse.yilmaz@example.com`,
        providerReference: 'mock-abc123',
      };
      expectMatchesRequest('post', '/admin/bookings/{bookingId}/resolution', body);
      const ok = await h.http().post(url).set(bearer(ops.token)).send(body).expect(200);
      expectMatchesResponse('post', '/admin/bookings/{bookingId}/resolution', 200, ok.body);
      expect(ok.body.booking).toMatchObject({
        status: 'CONFIRMED',
        providerReference: 'MOCK-ABC123',
      });
      await h.driver.drain();
      const b = (await getBooking(h, booking.id, auth)).body;
      expect(b).toMatchObject({
        status: 'FULFILLED',
        isConfirmed: true,
        paymentStatus: 'CAPTURED',
      });

      const audit = h.data.tables.audit.filter((a) => a.action === 'STAFF_RESOLUTION');
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({
        actorType: 'STAFF',
        actorId: ops.userId,
        entityId: booking.id,
      });
      expect(JSON.stringify(audit[0].data)).not.toContain('ayse.yilmaz@example.com');
      const transition = [...h.data.tables.transitions.values()]
        .flat()
        .find((t) => t.bookingId === booking.id && t.toStatus === 'CONFIRMED');
      expect(transition?.actor).toBe(`STAFF:${ops.userId}`);
    });

    it('VOID_OR_REFUND_PENDING provizyonu iptal eder → REFUNDED', async () => {
      h = await harness({ timeoutMs: 30 });
      const { booking, auth } = await manualReviewBooking(h);
      const admin = await staffSession(h, ['ADMIN']);
      await h
        .http()
        .post(`/v1/admin/bookings/${booking.id}/resolution`)
        .set(bearer(admin.token))
        .send({ toStatus: 'VOID_OR_REFUND_PENDING', reason: REASON })
        .expect(200);
      await h.driver.drain();
      const b = (await getBooking(h, booking.id, auth)).body;
      expect(b).toMatchObject({ status: 'REFUNDED', paymentStatus: 'VOIDED' });
      expect(h.gateway.calls.map((c) => c.op)).toEqual(['void']);
      // Manuel incelemede olmayan rezervasyon çözülemez.
      const again = await h
        .http()
        .post(`/v1/admin/bookings/${booking.id}/resolution`)
        .set(bearer(admin.token))
        .send({ toStatus: 'FAILED', reason: REASON })
        .expect(409);
      expect(again.body.code).toBe('INVALID_BOOKING_STATE');
    });
  });

  describe('PII ve arama', () => {
    it('OPERATIONS/FINANCE maskeli, SUPPORT/ADMIN açık görür; açık görüntüleme denetlenir', async () => {
      h = await harness();
      const { booking } = await bookAndPay(h);
      await h.driver.drain();
      const ops = await staffSession(h, ['OPERATIONS']);
      const fin = await staffSession(h, ['FINANCE']);
      const support = await staffSession(h, ['SUPPORT']);

      for (const s of [ops, fin]) {
        const res = await h
          .http()
          .get(`/v1/admin/bookings/${booking.id}`)
          .set(bearer(s.token))
          .expect(200);
        expectMatchesResponse('get', '/admin/bookings/{bookingId}', 200, res.body);
        expect(res.body.pii.access).toBe('MASKED');
        const text = JSON.stringify(res.body);
        expect(text).not.toMatch(
          /Ayşe|Yılmaz|10000000146|ayse\.yilmaz@example\.com|905551112233|1990-05-17/,
        );
        expect(res.body.pii.travellers[0].nationalId).toBe('*********46');
      }
      expect(h.data.tables.audit.filter((a) => a.action === 'PII_VIEWED')).toHaveLength(0);

      const full = await h
        .http()
        .get(`/v1/admin/bookings/${booking.id}`)
        .set(bearer(support.token))
        .expect(200);
      expectMatchesResponse('get', '/admin/bookings/{bookingId}', 200, full.body);
      expect(full.body.pii).toMatchObject({
        access: 'FULL',
        contact: { email: 'ayse.yilmaz@example.com' },
        travellers: [{ firstName: 'Ayşe', nationalId: '10000000146' }],
      });
      expect(full.body.booking.contactEmailMasked).not.toContain('ayse.yilmaz');
      expect(full.body.payments).toHaveLength(1);
      expect(full.body.audit.length).toBeGreaterThan(0);
      const viewed = h.data.tables.audit.filter((a) => a.action === 'PII_VIEWED');
      expect(viewed).toHaveLength(1);
      expect(viewed[0]).toMatchObject({ actorId: support.userId, entityId: booking.id });

      // Arama: e-posta (kör indeks), PNR, işlem no, durum.
      const byEmail = await h
        .http()
        .get('/v1/admin/bookings')
        .query({ q: 'Ayse.Yilmaz@example.com' })
        .set(bearer(fin.token))
        .expect(200);
      expectMatchesResponse('get', '/admin/bookings', 200, byEmail.body);
      expect(byEmail.body.items.map((x: Json) => x.id)).toEqual([booking.id]);
      expect(JSON.stringify(byEmail.body)).not.toContain('ayse.yilmaz@example.com');
      const pnr = full.body.booking.providerReference as string;
      const byRef = await h
        .http()
        .get('/v1/admin/bookings')
        .query({ q: pnr.toLowerCase() })
        .set(bearer(fin.token))
        .expect(200);
      expect(byRef.body.items).toHaveLength(1);
      const byId = await h
        .http()
        .get('/v1/admin/bookings')
        .query({ q: booking.id })
        .set(bearer(fin.token))
        .expect(200);
      expect(byId.body.items).toHaveLength(1);
      const none = await h
        .http()
        .get('/v1/admin/bookings')
        .query({ q: 'baska@example.com', status: 'FULFILLED' })
        .set(bearer(fin.token))
        .expect(200);
      expect(none.body.items).toEqual([]);
      const byStatus = await h
        .http()
        .get('/v1/admin/bookings')
        .query({ status: 'FULFILLED,CAPTURED', productType: 'FLIGHT' })
        .set(bearer(fin.token))
        .expect(200);
      expect(byStatus.body.items).toHaveLength(1);
      await h
        .http()
        .get('/v1/admin/bookings')
        .query({ status: 'YOK' })
        .set(bearer(fin.token))
        .expect(422);
    });
  });

  describe('iade (dört göz)', () => {
    it('talep AWAITING_APPROVAL; talep eden onaylayamaz; FINANCE onayı → sandbox iade', async () => {
      h = await harness();
      const { booking, auth } = await bookAndPay(h, true);
      await h.driver.drain();
      const admin = await staffSession(h, ['ADMIN']);
      const fin = await staffSession(h, ['FINANCE']);
      const support = await staffSession(h, ['SUPPORT']);
      const url = `/v1/admin/bookings/${booking.id}/refunds`;

      const tooMuch = await h
        .http()
        .post(url)
        .set(bearer(support.token))
        .send({
          amount: { amountMinor: booking.total.amountMinor + 1, currency: 'TRY' },
          reasonCode: 'GOODWILL',
          note: REASON,
        })
        .expect(422);
      expect(tooMuch.body.code).toBe('REFUND_EXCEEDS_CAPTURED');
      await h
        .http()
        .post(url)
        .set(bearer(support.token))
        .send({ amount: { amountMinor: 5000, currency: 'TRY' }, reasonCode: 'GOODWILL' })
        .expect(422);

      const body = {
        amount: { amountMinor: 5000, currency: 'TRY' },
        reasonCode: 'SERVICE_FAILURE',
        note: REASON,
      };
      expectMatchesRequest('post', '/admin/bookings/{bookingId}/refunds', body);
      const req = await h.http().post(url).set(bearer(admin.token)).send(body).expect(201);
      expectMatchesResponse('post', '/admin/bookings/{bookingId}/refunds', 201, req.body);
      expect(req.body).toMatchObject({ status: 'AWAITING_APPROVAL', requestedBy: admin.userId });
      const refundCalls = () => h.gateway.calls.filter((c) => c.op === 'refund');
      expect(refundCalls()).toEqual([]);

      const queue = await h.http().get('/v1/admin/refunds').set(bearer(fin.token)).expect(200);
      expectMatchesResponse('get', '/admin/refunds', 200, queue.body);
      expect(queue.body.items.map((r: Json) => r.id)).toEqual([req.body.id]);

      const self = await h
        .http()
        .post(`/v1/admin/refunds/${req.body.id}/approve`)
        .set(bearer(admin.token))
        .send({ note: REASON })
        .expect(403);
      expect(self.body.code).toBe('FOUR_EYES_REQUIRED');
      await h
        .http()
        .post(`/v1/admin/refunds/${req.body.id}/approve`)
        .set(bearer(fin.token))
        .send({})
        .expect(422);

      const ok = await h
        .http()
        .post(`/v1/admin/refunds/${req.body.id}/approve`)
        .set(bearer(fin.token))
        .send({ note: 'Hizmet aksaması nedeniyle onaylandı.' })
        .expect(200);
      expectMatchesResponse('post', '/admin/refunds/{refundId}/approve', 200, ok.body);
      expect(ok.body).toMatchObject({ status: 'PENDING', decidedBy: fin.userId });
      await h.driver.drain();
      expect(refundCalls().map((c) => c.amountMinor)).toEqual([5000]);
      expect(h.data.tables.refunds.get(req.body.id)?.status).toBe('SUCCEEDED');
      const b = (await getBooking(h, booking.id, auth)).body;
      expect(b.status).toBe('FULFILLED'); // kısmi iyi niyet iadesi rezervasyonu iptal etmez
      expect(h.data.tables.notifications.map((n) => n.template)).toContain('REFUND_ISSUED');

      const twice = await h
        .http()
        .post(`/v1/admin/refunds/${req.body.id}/reject`)
        .set(bearer(fin.token))
        .send({ note: REASON })
        .expect(409);
      expect(twice.body.code).toBe('REFUND_NOT_AWAITING_APPROVAL');
      const actions = h.data.tables.audit.map((a) => a.action);
      expect(actions).toEqual(expect.arrayContaining(['REFUND_REQUESTED', 'REFUND_APPROVED']));
    });

    it('ret: para hareketi olmaz', async () => {
      h = await harness();
      const { booking } = await bookAndPay(h, true);
      await h.driver.drain();
      const support = await staffSession(h, ['SUPPORT']);
      const fin = await staffSession(h, ['FINANCE']);
      const req = await h
        .http()
        .post(`/v1/admin/bookings/${booking.id}/refunds`)
        .set(bearer(support.token))
        .send({
          amount: { amountMinor: 1000, currency: 'TRY' },
          reasonCode: 'GOODWILL',
          note: REASON,
        })
        .expect(201);
      const rej = await h
        .http()
        .post(`/v1/admin/refunds/${req.body.id}/reject`)
        .set(bearer(fin.token))
        .send({ note: 'Politika dışında, reddedildi.' })
        .expect(200);
      expectMatchesResponse('post', '/admin/refunds/{refundId}/reject', 200, rej.body);
      expect(rej.body.status).toBe('REJECTED');
      await h.driver.drain();
      expect(h.gateway.calls.filter((c) => c.op === 'refund')).toEqual([]);
    });
  });

  describe('iptal/değişiklik talepleri', () => {
    it('CHANGE talebi: onay → tamamlama; uygunsuz karar 409; müşteri bilgilendirilir', async () => {
      h = await harness();
      const { booking, auth } = await bookAndPay(h, true);
      await h.driver.drain();
      const ops = await staffSession(h, ['OPERATIONS']);
      const reqRes = await h
        .http()
        .post(`/v1/bookings/${booking.id}/cancellation-requests`)
        .set(authHeaders(auth))
        .set('Idempotency-Key', randomUUID())
        .send({
          type: 'CHANGE',
          reason: 'PLAN_CHANGED',
          note: 'Tarihi bir gün ileri almak istiyorum',
        })
        .expect(202);
      const list = await h
        .http()
        .get('/v1/admin/cancellation-requests')
        .set(bearer(ops.token))
        .expect(200);
      expectMatchesResponse('get', '/admin/cancellation-requests', 200, list.body);
      expect(list.body.items.map((c: Json) => c.id)).toEqual([reqRes.body.id]);

      const url = `/v1/admin/cancellation-requests/${reqRes.body.id}/decision`;
      const early = await h
        .http()
        .post(url)
        .set(bearer(ops.token))
        .send({ decision: 'COMPLETE', note: REASON })
        .expect(409);
      expect(early.body.code).toBe('INVALID_REQUEST_STATE');
      const ok = await h
        .http()
        .post(url)
        .set(bearer(ops.token))
        .send({ decision: 'APPROVE', note: REASON })
        .expect(200);
      expectMatchesResponse(
        'post',
        '/admin/cancellation-requests/{requestId}/decision',
        200,
        ok.body,
      );
      expect(ok.body).toMatchObject({ status: 'APPROVED', decidedBy: ops.userId });
      const done = await h
        .http()
        .post(url)
        .set(bearer(ops.token))
        .send({ decision: 'COMPLETE', note: REASON })
        .expect(200);
      expect(done.body.status).toBe('COMPLETED');

      const mine = await h
        .http()
        .get(`/v1/bookings/${booking.id}/cancellation-requests`)
        .set(authHeaders(auth))
        .expect(200);
      expectMatchesResponse('get', '/bookings/{bookingId}/cancellation-requests', 200, mine.body);
      expect(mine.body.items[0]).toMatchObject({ id: reqRes.body.id, status: 'COMPLETED' });
      await h.driver.drain();
      expect(
        h.data.tables.notifications.filter((n) => n.template === 'REQUEST_UPDATED'),
      ).toHaveLength(2);
      expect(
        h.data.tables.audit.filter((a) => a.action === 'CANCELLATION_REQUEST_DECIDED'),
      ).toHaveLength(2);
    });
  });

  describe('mutabakat', () => {
    it('kapalı rezervasyonda tahsil edilmiş para ve tutar uyuşmazlığı listelenir', async () => {
      h = await harness();
      const a = await bookAndPay(h, true);
      const b = await bookAndPay(h);
      await h.driver.drain();
      const fin = await staffSession(h, ['FINANCE']);
      // Elle bozulmuş kayıtlar (mutabakatın yakalaması gereken durumlar).
      const rowA = h.data.tables.bookings.get(a.booking.id)!;
      h.data.tables.bookings.set(a.booking.id, { ...rowA, status: 'CANCELLED' });
      const payB = [...h.data.tables.payments.values()].find((p) => p.bookingId === b.booking.id)!;
      h.data.tables.payments.set(payB.id, { ...payB, capturedMinor: payB.capturedMinor - 100 });

      const res = await h
        .http()
        .get('/v1/admin/reconciliation')
        .query({ from: '2026-12-17T00:00:00Z', to: '2026-12-19T00:00:00Z' })
        .set(bearer(fin.token))
        .expect(200);
      expectMatchesResponse('get', '/admin/reconciliation', 200, res.body);
      expect(res.body.mock).toBe(true);
      expect(res.body.totals.bookings).toBe(2);
      const kinds = res.body.mismatches.map((m: Json) => [m.kind, m.bookingId]);
      expect(kinds).toEqual(
        expect.arrayContaining([
          ['CAPTURED_ON_CLOSED_BOOKING', a.booking.id],
          ['AMOUNT_MISMATCH', b.booking.id],
        ]),
      );
      const wide = await h
        .http()
        .get('/v1/admin/reconciliation')
        .query({ from: '2026-10-01T00:00:00Z', to: '2026-12-19T00:00:00Z' })
        .set(bearer(fin.token))
        .expect(422);
      expectMatchesResponse('get', '/admin/reconciliation', 422, wide.body);
    });
  });

  describe('denetim kaydı', () => {
    it('yalnız ADMIN sorgular; her admin çağrısı kaydedilir; değiştirme/silme ucu yoktur', async () => {
      h = await harness();
      const admin = await staffSession(h, ['ADMIN']);
      const support = await staffSession(h, ['SUPPORT']);
      await h.http().get('/v1/admin/providers').set(bearer(support.token)).expect(200);
      const res = await h
        .http()
        .get('/v1/admin/audit-events')
        .query({ action: 'ADMIN_API_CALL', actorId: support.userId })
        .set(bearer(admin.token))
        .expect(200);
      expectMatchesResponse('get', '/admin/audit-events', 200, res.body);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0].data).toMatchObject({ status: 200 });
      expect(res.body.items[0].entityId).toContain('providers');
      const id = res.body.items[0].id as string;
      await h.http().delete(`/v1/admin/audit-events/${id}`).set(bearer(admin.token)).expect(404);
      await h
        .http()
        .patch(`/v1/admin/audit-events/${id}`)
        .set(bearer(admin.token))
        .send({})
        .expect(404);
      await h
        .http()
        .get('/v1/admin/audit-events')
        .query({ action: 'x' })
        .set(bearer(admin.token))
        .expect(422);
    });

    it('sağlayıcı görünümü devre kesici ayrıntısını içerir', async () => {
      h = await harness();
      const ops = await staffSession(h, ['OPERATIONS']);
      const res = await h.http().get('/v1/admin/providers').set(bearer(ops.token)).expect(200);
      expectMatchesResponse('get', '/admin/providers', 200, res.body);
      expect(res.body.providers.every((p: Json) => p.mock === true && 'resilience' in p)).toBe(
        true,
      );
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['x-request-id']).toBeDefined();
    });
  });
});
