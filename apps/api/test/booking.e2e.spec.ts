/**
 * Rezervasyon + sandbox ödeme akışları (e2e, Docker'sız): bellek içi depo, sabit saat, mock sağlayıcılar,
 * senkron outbox sürücüsü. Yanıtlar OpenAPI sözleşmesine karşı doğrulanır.
 */
import { randomUUID } from 'node:crypto';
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
  RETURN_URL,
  statuses,
  webhook,
} from './support/booking';
import { expectMatchesRequest, expectMatchesResponse } from './support/openapi';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

describe('Rezervasyon ve ödeme (e2e)', () => {
  let h: Harness;
  afterEach(async () => h?.close());

  async function bookAndPay(
    hh: Harness,
    opts: { auth?: { token?: string; guest?: string }; hotel?: boolean } = {},
  ): Promise<{ booking: Json; auth: { token?: string; guest?: string }; session: Json }> {
    const body = opts.hotel
      ? hotelBooking(await hotelOffer(hh))
      : flightBooking(await flightOffer(hh));
    const res = await create(hh, body, opts.auth ?? {}).expect(201);
    const auth = opts.auth ?? { guest: res.body.guestAccessToken };
    const ps = await paymentSession(hh, res.body.id, auth).expect(201);
    return { booking: res.body, auth, session: ps.body };
  }

  describe('başarı', () => {
    it('AUTHORIZE_THEN_CAPTURE: reprice → provizyon → PNR → tahsilat → e-bilet', async () => {
      h = await harness();
      const user = await register(h);
      const auth = { token: user.accessToken };
      const body = flightBooking(await flightOffer(h));
      expectMatchesRequest('post', '/bookings', body);
      const key = randomUUID();
      const res = await create(h, body, auth, key).expect(201);
      expectMatchesResponse('post', '/bookings', 201, res.body);
      expect(res.body).toMatchObject({
        status: 'AWAITING_PAYMENT',
        isConfirmed: false,
        providerReference: null,
        paymentStatus: 'NONE',
        paymentFlow: 'AUTHORIZE_THEN_CAPTURE',
        priceChange: null,
        provider: { id: 'mock-ucus-a', mock: true },
        summary: 'IST → AYT, 15 Oca 2027, 1 yetişkin',
      });
      expect(res.body.guestAccessToken).toBeUndefined();
      expect(statuses(res.body.timeline)).toEqual(['DRAFT', 'REPRICING', 'AWAITING_PAYMENT']);
      expect(JSON.stringify(res.body)).not.toMatch(/Ayşe|10000000146|providerOfferRef|holdId/);

      // Aynı anahtar + aynı gövde → ilk yanıtın aynısı, 200.
      const replay = await create(h, body, auth, key).expect(200);
      expectMatchesResponse('post', '/bookings', 200, replay.body);
      expect(replay.body).toEqual(res.body);
      expect(h.data.tables.bookings.size).toBe(1);

      const ps = await paymentSession(h, res.body.id, auth).expect(201);
      expectMatchesResponse('post', '/bookings/{bookingId}/payment-session', 201, ps.body);
      expect(ps.body).toMatchObject({ mode: 'sandbox', amount: res.body.total });
      expect(ps.body.checkoutUrl).toBe(`http://localhost:3000/v1/sandbox/checkout/${ps.body.id}`);

      const page = await h.http().get(`/v1/sandbox/checkout/${ps.body.id}`).expect(200);
      expect(page.headers['content-type']).toMatch(/text\/html/);
      expect(page.text).not.toMatch(/<input|<script|kart numarası/i);
      expect(page.text).toContain('Deneme kartı seçin');
      const bank = await h
        .http()
        .get(`/v1/sandbox/checkout/${ps.body.id}?kart=insufficient_funds`)
        .expect(200);
      expect(bank.text).toContain('value="insufficient_funds"');
      expect(bank.text).not.toMatch(/<input|<script/i);
      // Tanınmayan kart parametresi sayfaya yansımaz.
      const odd = await h
        .http()
        .get(`/v1/sandbox/checkout/${ps.body.id}?kart=%3Cb%3Ex&kart=constructor`)
        .expect(200);
      expect(odd.text).not.toContain('<b>x');
      expect(odd.text).toContain('Deneme kartı seçin');
      expect(page.headers['content-security-policy']).toMatch(/default-src 'none'/);
      expect(page.headers['content-security-policy']).toMatch(
        /form-action 'self' http:\/\/localhost:8081/,
      );

      const done = await checkout(h, ps.body.id, 'success').expect(303);
      expect(done.headers.location).toBe(
        `${RETURN_URL}?bookingId=${res.body.id}&sessionId=${ps.body.id}&result=success`,
      );
      let b = (await getBooking(h, res.body.id, auth).expect(200)).body;
      expect(b.status).toBe('BOOKING_PENDING');
      expect(b.paymentStatus).toBe('AUTHORIZED');
      expect(b.isConfirmed).toBe(false);

      await h.driver.drain();
      b = (await getBooking(h, res.body.id, auth).expect(200)).body;
      expectMatchesResponse('get', '/bookings/{bookingId}', 200, b);
      expect(b).toMatchObject({
        status: 'FULFILLED',
        isConfirmed: true,
        paymentStatus: 'CAPTURED',
      });
      expect(b.providerReference).toMatch(/^MOCK-/);
      expect(statuses(b.timeline)).toEqual([
        'DRAFT',
        'REPRICING',
        'AWAITING_PAYMENT',
        'PAYMENT_AUTHORIZED',
        'BOOKING_PENDING',
        'CONFIRMED',
        'CAPTURED',
        'FULFILLED',
      ]);
      expect(h.gateway.calls.map((c) => c.op)).toEqual(['capture']);
      expect(h.gateway.calls[0].amountMinor).toBe(res.body.total.amountMinor);

      // Her geçiş audit kaydı üretir.
      const audits = h.data.tables.audit.filter(
        (a) => a.entityId === b.id && a.action === 'BOOKING_STATUS_CHANGED',
      );
      expect(audits).toHaveLength(7);

      const notes = await h.http().get('/v1/me/notifications').set(authHeaders(auth)).expect(200);
      expectMatchesResponse('get', '/me/notifications', 200, notes.body);
      expect(notes.body.items.map((n: Json) => n.template).sort()).toEqual([
        'BOOKING_CONFIRMED',
        'E_TICKET_ISSUED',
      ]);
      expect(notes.body.items.every((n: Json) => n.mock === true)).toBe(true);

      const list = await h.http().get('/v1/bookings').set(authHeaders(auth)).expect(200);
      expectMatchesResponse('get', '/bookings', 200, list.body);
      expect(list.body.items.map((x: Json) => x.id)).toEqual([b.id]);
    });

    it('CAPTURE_THEN_COMPENSATE (provizyonsuz kuruluş), misafir otel rezervasyonu', async () => {
      h = await harness({ env: { SANDBOX_PAYMENT_FLOW: 'CAPTURE_THEN_COMPENSATE' } });
      const { booking, auth, session } = await bookAndPay(h, { hotel: true });
      expect(booking.guestAccessToken).toMatch(/^gat_/);
      expect(booking.paymentFlow).toBe('CAPTURE_THEN_COMPENSATE');
      expect(booking.summary).toMatch(/20 Oca 2027 – 23 Oca 2027, 3 gece, 2 yetişkin/);
      // Misafir jetonu sonraki okumalarda dönmez.
      const again = (await getBooking(h, booking.id, auth).expect(200)).body;
      expect(again.guestAccessToken).toBeUndefined();

      await checkout(h, session.id, 'success').expect(303);
      let b = (await getBooking(h, booking.id, auth).expect(200)).body;
      expect(b.status).toBe('BOOKING_PENDING');
      expect(b.paymentStatus).toBe('CAPTURED');
      await h.driver.drain();
      b = (await getBooking(h, booking.id, auth).expect(200)).body;
      expect(b).toMatchObject({
        status: 'FULFILLED',
        isConfirmed: true,
        paymentStatus: 'CAPTURED',
      });
      expect(statuses(b.timeline)).toEqual([
        'DRAFT',
        'REPRICING',
        'AWAITING_PAYMENT',
        'BOOKING_PENDING',
        'CONFIRMED',
        'CAPTURED',
        'FULFILLED',
      ]);
      expect(h.gateway.calls).toEqual([]); // ayrı tahsilat çağrısı yok
    });
  });

  describe('fiyat değişimi', () => {
    it('PRICE_CHANGED → açık onay; eski tutarla onay PRICE_CHANGED_AGAIN', async () => {
      h = await harness();
      const offerId = await flightOffer(h);
      h.mocks.ucusA.setBehavior({ forced: { reprice: 'INCREASE' } });
      const res = await create(h, flightBooking(offerId)).expect(201);
      expectMatchesResponse('post', '/bookings', 201, res.body);
      const auth = { guest: res.body.guestAccessToken };
      expect(res.body.status).toBe('PRICE_CHANGED');
      const pc = res.body.priceChange;
      expect(pc.newTotal.amountMinor).toBeGreaterThan(pc.previousTotal.amountMinor);
      expect(res.body.total).toEqual(pc.newTotal);
      expect(pc.expiresAt).toBe(res.body.expiresAt);

      const blocked = await paymentSession(h, res.body.id, auth).expect(409);
      expect(blocked.body.code).toBe('PRICE_CHANGE_NOT_ACCEPTED');

      const accept = (total: Json) =>
        h
          .http()
          .post(`/v1/bookings/${res.body.id}/accept-price`)
          .set(authHeaders(auth))
          .set('Idempotency-Key', randomUUID())
          .send({ acceptedTotal: total });
      const stale = await accept(pc.previousTotal).expect(409);
      expectMatchesResponse('post', '/bookings/{bookingId}/accept-price', 409, stale.body);
      expect(stale.body.code).toBe('PRICE_CHANGED_AGAIN');
      expect(stale.body.currentTotal).toEqual(pc.newTotal);

      const ok = await accept(pc.newTotal).expect(200);
      expectMatchesResponse('post', '/bookings/{bookingId}/accept-price', 200, ok.body);
      expect(ok.body.status).toBe('AWAITING_PAYMENT');
      expect(statuses(ok.body.timeline).slice(-2)).toEqual(['PRICE_CHANGED', 'AWAITING_PAYMENT']);
      await paymentSession(h, res.body.id, auth).expect(201);
    });

    it('onay anında teyit eskiyse yeniden sorgulanır; tekrar değiştiyse PRICE_CHANGED_AGAIN', async () => {
      h = await harness();
      const offerId = await flightOffer(h);
      h.mocks.ucusA.setBehavior({ forced: { reprice: 'INCREASE' } });
      const res = await create(h, flightBooking(offerId)).expect(201);
      const auth = { guest: res.body.guestAccessToken };
      h.mocks.ucusA.setBehavior({ forced: { reprice: 'DECREASE' } });
      h.clock.advance(16 * 60_000);
      const r = await h
        .http()
        .post(`/v1/bookings/${res.body.id}/accept-price`)
        .set(authHeaders(auth))
        .set('Idempotency-Key', randomUUID())
        .send({ acceptedTotal: res.body.total })
        .expect(409);
      expect(r.body.code).toBe('PRICE_CHANGED_AGAIN');
      const b = (await getBooking(h, res.body.id, auth)).body;
      expect(b.status).toBe('PRICE_CHANGED');
      expect(b.total.amountMinor).toBeLessThan(res.body.total.amountMinor);
    });

    it('ödeme oturumunda fiyat teyidi 15 dk eskiyse 409 PRICE_REVALIDATION_REQUIRED, sonra devam', async () => {
      h = await harness();
      const res = await create(h, flightBooking(await flightOffer(h))).expect(201);
      const auth = { guest: res.body.guestAccessToken };
      h.clock.advance(16 * 60_000);
      const r = await paymentSession(h, res.body.id, auth).expect(409);
      expect(r.body.code).toBe('PRICE_REVALIDATION_REQUIRED');
      expect(r.body.bookingStatus).toBe('AWAITING_PAYMENT');
      await paymentSession(h, res.body.id, auth).expect(201);
    });
  });

  describe('stok ve sağlayıcı hataları', () => {
    it('stok tükenmesi (reprice) → 409 OFFER_SOLD_OUT, rezervasyon FAILED', async () => {
      h = await harness();
      const offerId = await flightOffer(h);
      h.mocks.ucusA.setBehavior({ forced: { reprice: 'SOLD_OUT' } });
      const r = await create(h, flightBooking(offerId)).expect(409);
      expectMatchesResponse('post', '/bookings', 409, r.body);
      expect(r.body.code).toBe('OFFER_SOLD_OUT');
      const [b] = [...h.data.tables.bookings.values()];
      expect(b.status).toBe('FAILED');
    });

    it('sağlayıcı zaman aşımı (reprice) → 503 PROVIDER_UNAVAILABLE', async () => {
      h = await harness({ timeoutMs: 30 });
      const offerId = await flightOffer(h);
      h.mocks.ucusA.setBehavior({ forced: { hang: true } });
      const r = await create(h, flightBooking(offerId)).expect(503);
      expectMatchesResponse('post', '/bookings', 503, r.body);
      expect(r.body.code).toBe('PROVIDER_UNAVAILABLE');
    });

    it('sağlayıcı zaman aşımı (book) → sonuç belirsiz: otomatik tekrar yok, REQUIRES_MANUAL_REVIEW', async () => {
      h = await harness({ timeoutMs: 30 });
      const { booking, auth, session } = await bookAndPay(h);
      await checkout(h, session.id, 'success').expect(303);
      h.mocks.ucusA.setBehavior({ forced: { hang: true } });
      const bookSpy = jest.spyOn(h.mocks.ucusA, 'book');
      await h.driver.drain();
      const b = (await getBooking(h, booking.id, auth)).body;
      expect(b.status).toBe('REQUIRES_MANUAL_REVIEW');
      expect(b.paymentStatus).toBe('AUTHORIZED'); // telafi manuel mutabakatta
      expect(bookSpy).toHaveBeenCalledTimes(1);
      expect(h.gateway.calls).toEqual([]);
    });

    it('başarısız booking (sağlayıcı FAILED) → BOOKING_FAILED → provizyon iptali → REFUNDED', async () => {
      h = await harness({ behavior: { bookOutcome: 'FAILED' } });
      const { booking, auth, session } = await bookAndPay(h);
      await checkout(h, session.id, 'success').expect(303);
      await h.driver.drain();
      const b = (await getBooking(h, booking.id, auth)).body;
      expect(b).toMatchObject({ status: 'REFUNDED', paymentStatus: 'VOIDED', isConfirmed: false });
      expect(statuses(b.timeline).slice(-3)).toEqual([
        'BOOKING_FAILED',
        'VOID_OR_REFUND_PENDING',
        'REFUNDED',
      ]);
      expect(h.gateway.calls.map((c) => c.op)).toEqual(['void']);
      const templates = h.data.tables.notifications.map((n) => n.template);
      expect(templates).toEqual(expect.arrayContaining(['BOOKING_FAILED', 'REFUND_ISSUED']));
    });

    it('provizyonsuz akışta başarısız booking → tahsilat iade edilir (telafi)', async () => {
      h = await harness({ env: { SANDBOX_PAYMENT_FLOW: 'CAPTURE_THEN_COMPENSATE' } });
      // mock-otel-b rezervasyon yeteneğini desteklemez → book `unsupported`.
      const res = await create(h, hotelBooking(await hotelOffer(h, 'mock-otel-b'))).expect(201);
      const auth = { guest: res.body.guestAccessToken };
      const ps = await paymentSession(h, res.body.id, auth).expect(201);
      await checkout(h, ps.body.id, 'success').expect(303);
      await h.driver.drain();
      const b = (await getBooking(h, res.body.id, auth)).body;
      expect(b).toMatchObject({ status: 'REFUNDED', paymentStatus: 'REFUNDED' });
      expect(h.gateway.calls.map((c) => c.op)).toEqual(['refund']);
      const [refund] = [...h.data.tables.refunds.values()];
      expect(refund).toMatchObject({
        status: 'SUCCEEDED',
        amountMinor: res.body.total.amountMinor,
      });
    });

    it('tahsilat geçici hatası yeniden denenir; deneme hakkı biterse dead-letter → manuel inceleme', async () => {
      h = await harness();
      const { booking, auth, session } = await bookAndPay(h);
      await checkout(h, session.id, 'success').expect(303);
      h.gateway.setBehavior({ capture: 'ERROR' });
      for (let i = 0; i < 8; i++) {
        await h.driver.drain();
        h.clock.advance(5 * 60_000);
      }
      const b = (await getBooking(h, booking.id, auth)).body;
      expect(b.status).toBe('REQUIRES_MANUAL_REVIEW');
      const dead = [...h.data.tables.outbox.values()].filter((e) => e.status === 'DEAD');
      expect(dead.map((e) => e.topic)).toEqual(['payment.capture']);
      expect(dead[0].attempts).toBe(6);
    });
  });

  describe('webhook', () => {
    it('çift webhook zararsız; sıra dışı (captured önce) güvenli', async () => {
      h = await harness();
      const { booking, auth, session } = await bookAndPay(h);
      const base = {
        sessionId: session.id,
        bookingId: booking.id,
        pspReference: 'SBX-TEST-1',
        amount: session.amount,
        occurredAt: h.clock.now().toISOString(),
      };
      const captured = { ...base, eventId: 'evt_cap_1', type: 'payment.captured' };
      const authorized = { ...base, eventId: 'evt_auth_1', type: 'payment.authorized' };
      await webhook(h, captured).expect(204);
      await webhook(h, captured).expect(204); // tekrar
      await webhook(h, authorized).expect(204); // sıra dışı, yok sayılır
      let b = (await getBooking(h, booking.id, auth)).body;
      expect(b.status).toBe('BOOKING_PENDING');
      expect(b.paymentStatus).toBe('CAPTURED');
      const transitionsBefore = h.data.tables.transitions.length;
      await webhook(h, captured).expect(204);
      expect(h.data.tables.transitions.length).toBe(transitionsBefore);
      const results = [...h.data.tables.webhooks.values()].map((w) => w.result);
      expect(results).toEqual(['APPLIED', 'OUT_OF_ORDER_IGNORED']);

      await h.driver.drain();
      b = (await getBooking(h, booking.id, auth)).body;
      expect(b.status).toBe('FULFILLED');
      expect(h.gateway.calls).toEqual([]); // zaten tahsil edilmişti
    });

    it('geçersiz, eskimiş ve bozuk imzalar 401; gövde değişikliği reddedilir', async () => {
      h = await harness();
      const { booking, session } = await bookAndPay(h);
      const ev = {
        eventId: 'evt_x',
        type: 'payment.authorized',
        sessionId: session.id,
        bookingId: booking.id,
        occurredAt: h.clock.now().toISOString(),
      };
      const bad = await webhook(h, ev, { secret: 'yanlis-sir-yanlis-sir-yanlis-sir-00' }).expect(
        401,
      );
      expectMatchesResponse('post', '/webhooks/payments/sandbox', 401, bad.body);
      expect(bad.body.code).toBe('WEBHOOK_SIGNATURE_INVALID');
      const old = Math.floor(h.clock.now().getTime() / 1000) - 6 * 60;
      await webhook(h, ev, { t: old }).expect(401);
      await webhook(h, ev, { signature: 'v1=abc' }).expect(401);
      await h
        .http()
        .post('/v1/webhooks/payments/sandbox')
        .set('Content-Type', 'application/json')
        .send(ev)
        .expect(401);
      expect(h.data.tables.webhooks.size).toBe(0);
      // İmzalı ama şemaya uymayan gövde → 400
      const r = await webhook(h, { eventId: 'evt_y', type: 'bilinmeyen' }).expect(400);
      expectMatchesResponse('post', '/webhooks/payments/sandbox', 400, r.body);
    });

    it.each([
      ['insufficient_funds', 'INSUFFICIENT_FUNDS', /bakiyesi veya limiti yetersiz/],
      ['declined', 'CARD_DECLINED', /Banka ödemeyi reddetti/],
      ['3ds_failed', 'THREE_DS_FAILED', /3D Secure/],
      ['cancelled', 'USER_CANCELLED', /vazgeçtiniz/],
    ] as const)('ret nedeni %s müşteriye ve kayda yansır', async (outcome, code, note) => {
      h = await harness();
      const { booking, auth, session } = await bookAndPay(h);
      await checkout(h, session.id, outcome).expect(303);
      const b = (await getBooking(h, booking.id, auth)).body;
      expect(b).toMatchObject({ status: 'PAYMENT_FAILED', paymentStatus: 'FAILED' });
      expect(b.timeline.at(-1).note).toMatch(note);
      expect([...h.data.tables.payments.values()].map((p) => p.failureCode)).toEqual([code]);
    });

    it('nesne prototipindeki adlar geçerli sonuç sayılmaz', async () => {
      h = await harness();
      const { session } = await bookAndPay(h);
      await checkout(h, session.id, 'constructor' as 'success').expect(400);
    });

    it('ödeme reddi → PAYMENT_FAILED, yeni oturumla tekrar denenebilir', async () => {
      h = await harness();
      const { booking, auth, session } = await bookAndPay(h);
      await checkout(h, session.id, '3ds_failed').expect(303);
      let b = (await getBooking(h, booking.id, auth)).body;
      expect(b).toMatchObject({ status: 'PAYMENT_FAILED', paymentStatus: 'FAILED' });
      // Aynı oturumda ikinci tıklama yeni olay üretmez.
      await checkout(h, session.id, 'success').expect(409);
      const ps2 = await paymentSession(h, booking.id, auth).expect(201);
      await checkout(h, ps2.body.id, 'success').expect(303);
      await h.driver.drain();
      b = (await getBooking(h, booking.id, auth)).body;
      expect(b.status).toBe('FULFILLED');
      expect(h.data.tables.notifications.map((n) => n.template)).toContain('PAYMENT_FAILED');
    });
  });

  describe('çift ödeme', () => {
    it('aynı Idempotency-Key ile aynı oturum; farklı anahtarla ikinci ödeme otomatik iptal edilir', async () => {
      h = await harness();
      const res = await create(h, flightBooking(await flightOffer(h))).expect(201);
      const auth = { guest: res.body.guestAccessToken };
      const key = randomUUID();
      const s1 = await paymentSession(h, res.body.id, auth, key).expect(201);
      const s1again = await paymentSession(h, res.body.id, auth, key).expect(201);
      expect(s1again.body).toEqual(s1.body);
      const s2 = await paymentSession(h, res.body.id, auth, randomUUID()).expect(201);
      expect(s2.body.id).not.toBe(s1.body.id);
      await checkout(h, s1.body.id, 'success').expect(303);
      await checkout(h, s2.body.id, 'success').expect(303);
      await h.driver.drain();
      const b = (await getBooking(h, res.body.id, auth)).body;
      expect(b).toMatchObject({ status: 'FULFILLED', paymentStatus: 'CAPTURED' });
      const payments = [...h.data.tables.payments.values()];
      expect(payments.map((p) => [p.sessionId, p.primary, p.status])).toEqual([
        [s1.body.id, true, 'CAPTURED'],
        [s2.body.id, false, 'VOIDED'],
      ]);
      expect(h.gateway.calls.map((c) => c.op).sort()).toEqual(['capture', 'void']);
    });

    it('aynı anahtar + farklı gövde → 422 IDEMPOTENCY_KEY_REUSED; anahtarsız → 422', async () => {
      h = await harness();
      const offerId = await flightOffer(h);
      const key = randomUUID();
      await create(h, flightBooking(offerId), {}, key).expect(201);
      const other = {
        ...flightBooking(offerId),
        contact: { email: 'b@example.com', phone: '+905551112244' },
      };
      const r = await create(h, other, {}, key).expect(422);
      expect(r.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
      const noKey = await h.http().post('/v1/bookings').send(flightBooking(offerId)).expect(422);
      expect(noKey.body.code).toBe('VALIDATION_ERROR');
    });

    it('eşzamanlı aynı anahtar: yalnız biri işlenir (kilit)', async () => {
      h = await harness();
      const offerId = await flightOffer(h);
      const key = randomUUID();
      // İlk istek reprice'ta beklerken ikincisi gelir.
      h.mocks.ucusA.setBehavior({ latencyMs: [80, 80] });
      const [a, b] = await Promise.all([
        create(h, flightBooking(offerId), {}, key),
        create(h, flightBooking(offerId), {}, key),
      ]);
      expect([a.status, b.status].sort()).toEqual([201, 409]);
      const busy = a.status === 409 ? a : b;
      expect(busy.body.code).toBe('IDEMPOTENCY_KEY_IN_PROGRESS');
      expect(h.data.tables.bookings.size).toBe(1);
    });
  });

  describe('geç onay ve süre', () => {
    it('sağlayıcı PENDING → periyodik kontrol → geç gelen onayla CONFIRMED', async () => {
      h = await harness({ behavior: { bookOutcome: 'PENDING', pendingConfirmMs: 60_000 } });
      const { booking, auth, session } = await bookAndPay(h);
      await checkout(h, session.id, 'success').expect(303);
      await h.driver.drain();
      let b = (await getBooking(h, booking.id, auth)).body;
      expect(b).toMatchObject({
        status: 'BOOKING_PENDING',
        isConfirmed: false,
        providerReference: null,
      });
      h.clock.advance(30_000);
      await h.driver.drain();
      expect((await getBooking(h, booking.id, auth)).body.status).toBe('BOOKING_PENDING');
      h.clock.advance(30_000);
      await h.driver.drain();
      b = (await getBooking(h, booking.id, auth)).body;
      expect(b).toMatchObject({ status: 'FULFILLED', isConfirmed: true });
      expect(b.providerReference).toMatch(/^MOCK-/);
    });

    it('onay hiç gelmezse kontrol sınırında REQUIRES_MANUAL_REVIEW', async () => {
      h = await harness({
        behavior: { bookOutcome: 'PENDING', pendingConfirmMs: 10 * 60 * 60_000 },
        env: { PROVIDER_POLL_MAX: '2', PROVIDER_POLL_INTERVAL_MS: '1000' },
      });
      const { booking, auth, session } = await bookAndPay(h);
      await checkout(h, session.id, 'success').expect(303);
      for (let i = 0; i < 4; i++) {
        await h.driver.drain();
        h.clock.advance(1000);
      }
      const b = (await getBooking(h, booking.id, auth)).body;
      expect(b.status).toBe('REQUIRES_MANUAL_REVIEW');
      expect(h.data.tables.notifications.map((n) => n.template)).toContain('UNDER_REVIEW');
    });

    it('ödeme süresi dolar → EXPIRED; geç gelen provizyon otomatik iptal edilir', async () => {
      h = await harness();
      const { booking, auth, session } = await bookAndPay(h);
      h.clock.advance(21 * 60_000);
      expect(await h.sweeper.sweep()).toBe(1);
      const b = (await getBooking(h, booking.id, auth)).body;
      expect(b.status).toBe('EXPIRED');
      const r = await paymentSession(h, booking.id, auth).expect(409);
      expect(r.body.code).toBe('BOOKING_EXPIRED');
      await webhook(h, {
        eventId: 'evt_late',
        type: 'payment.authorized',
        sessionId: session.id,
        bookingId: booking.id,
        pspReference: 'SBX-LATE',
        occurredAt: h.clock.now().toISOString(),
      }).expect(204);
      await h.driver.drain();
      expect([...h.data.tables.payments.values()][0].status).toBe('VOIDED');
      expect((await getBooking(h, booking.id, auth)).body.status).toBe('EXPIRED');
    });
  });

  describe('iptal ve iade', () => {
    it('kesinleşmiş otel rezervasyonu iptali → sağlayıcı iptali → iade → REFUNDED', async () => {
      h = await harness();
      const { booking, auth, session } = await bookAndPay(h, { hotel: true });
      await checkout(h, session.id, 'success').expect(303);
      await h.driver.drain();
      const input = { type: 'CANCEL', reason: 'PLAN_CHANGED', note: 'Tarih değişti' };
      expectMatchesRequest('post', '/bookings/{bookingId}/cancellation-requests', input);
      const r = await h
        .http()
        .post(`/v1/bookings/${booking.id}/cancellation-requests`)
        .set(authHeaders(auth))
        .set('Idempotency-Key', randomUUID())
        .send(input)
        .expect(202);
      expectMatchesResponse('post', '/bookings/{bookingId}/cancellation-requests', 202, r.body);
      expect(r.body).toMatchObject({ status: 'RECEIVED', type: 'CANCEL' });
      expect(r.body.estimatedRefund).toEqual(booking.total); // ücretsiz iptal süresi içinde
      await h.driver.drain();
      const b = (await getBooking(h, booking.id, auth)).body;
      expect(b).toMatchObject({
        status: 'REFUNDED',
        paymentStatus: 'REFUNDED',
        isConfirmed: false,
      });
      expect(statuses(b.timeline).slice(-3)).toEqual([
        'CANCELLATION_REQUESTED',
        'VOID_OR_REFUND_PENDING',
        'REFUNDED',
      ]);
      const [refund] = [...h.data.tables.refunds.values()];
      expect(refund).toMatchObject({
        amountMinor: booking.total.amountMinor,
        status: 'SUCCEEDED',
        reason: 'CANCELLATION',
      });
      expect([...h.data.tables.cancellations.values()][0].status).toBe('COMPLETED');
      expect(h.data.tables.notifications.map((n) => n.template)).toEqual(
        expect.arrayContaining(['CANCELLATION_RECEIVED', 'BOOKING_CANCELLED']),
      );
      // İkinci iptal talebi reddedilir.
      await h
        .http()
        .post(`/v1/bookings/${booking.id}/cancellation-requests`)
        .set(authHeaders(auth))
        .set('Idempotency-Key', randomUUID())
        .send(input)
        .expect(409);
    });

    it('iade PSP tarafında beklemede kalır, refund.succeeded webhook ile tamamlanır', async () => {
      h = await harness();
      const { booking, auth, session } = await bookAndPay(h, { hotel: true });
      await checkout(h, session.id, 'success').expect(303);
      await h.driver.drain();
      h.gateway.setBehavior({ refund: 'PENDING' });
      await h
        .http()
        .post(`/v1/bookings/${booking.id}/cancellation-requests`)
        .set(authHeaders(auth))
        .set('Idempotency-Key', randomUUID())
        .send({ type: 'CANCEL', reason: 'OTHER' })
        .expect(202);
      await h.driver.drain();
      let b = (await getBooking(h, booking.id, auth)).body;
      expect(b).toMatchObject({
        status: 'VOID_OR_REFUND_PENDING',
        paymentStatus: 'REFUND_PENDING',
      });
      const [refund] = [...h.data.tables.refunds.values()];
      const ev = {
        eventId: 'evt_rf_1',
        type: 'refund.succeeded',
        sessionId: session.id,
        bookingId: booking.id,
        pspReference: refund.pspReference,
        occurredAt: h.clock.now().toISOString(),
      };
      await webhook(h, ev).expect(204);
      await webhook(h, ev).expect(204);
      b = (await getBooking(h, booking.id, auth)).body;
      expect(b).toMatchObject({ status: 'REFUNDED', paymentStatus: 'REFUNDED' });
    });

    it('ödeme öncesi iptal ücretsiz ve doğrudan CANCELLED', async () => {
      h = await harness();
      const res = await create(h, flightBooking(await flightOffer(h))).expect(201);
      const r = await h
        .http()
        .post(`/v1/bookings/${res.body.id}/cancellation-requests`)
        .set(authHeaders({ guest: res.body.guestAccessToken }))
        .set('Idempotency-Key', randomUUID())
        .send({ type: 'CANCEL', reason: 'PLAN_CHANGED' })
        .expect(202);
      expect(r.body.status).toBe('COMPLETED');
      const b = (await getBooking(h, res.body.id, { guest: res.body.guestAccessToken })).body;
      expect(b.status).toBe('CANCELLED');
    });
  });

  describe('durum makinesi ve erişim', () => {
    it('izinsiz durum geçişi reddedilir (409) ve durum değişmez', async () => {
      h = await harness();
      const res = await create(h, flightBooking(await flightOffer(h))).expect(201);
      const auth = { guest: res.body.guestAccessToken };
      const r = await h
        .http()
        .post(`/v1/bookings/${res.body.id}/accept-price`)
        .set(authHeaders(auth))
        .set('Idempotency-Key', randomUUID())
        .send({ acceptedTotal: res.body.total })
        .expect(409);
      expect(r.body.code).toBe('INVALID_BOOKING_STATE');
      const change = await h
        .http()
        .post(`/v1/bookings/${res.body.id}/cancellation-requests`)
        .set(authHeaders(auth))
        .set('Idempotency-Key', randomUUID())
        .send({ type: 'CHANGE', reason: 'OTHER' })
        .expect(409);
      expect(change.body.code).toBe('CANCELLATION_NOT_ALLOWED');
      expect((await getBooking(h, res.body.id, auth)).body.status).toBe('AWAITING_PAYMENT');
    });

    it('IDOR: başka kullanıcının veya misafirin rezervasyonu 404; kimliksiz 401', async () => {
      h = await harness();
      const a = await register(h);
      const bUser = await register(h);
      const offerId = await flightOffer(h);
      const mine = await create(h, flightBooking(offerId), { token: a.accessToken }).expect(201);
      const guest = await create(h, flightBooking(offerId)).expect(201);

      const r = await getBooking(h, mine.body.id, { token: bUser.accessToken }).expect(404);
      expectMatchesResponse('get', '/bookings/{bookingId}', 404, r.body);
      await getBooking(h, mine.body.id, { guest: guest.body.guestAccessToken }).expect(404);
      await getBooking(h, guest.body.id, { token: a.accessToken }).expect(404);
      await getBooking(h, guest.body.id, { guest: 'gat_sahte' }).expect(404);
      const anon = await getBooking(h, mine.body.id, {}).expect(401);
      expectMatchesResponse('get', '/bookings/{bookingId}', 401, anon.body);
      await paymentSession(h, mine.body.id, { token: bUser.accessToken }).expect(404);
      const list = await h
        .http()
        .get('/v1/bookings')
        .set(authHeaders({ token: bUser.accessToken }))
        .expect(200);
      expect(list.body.items).toEqual([]);
      await h.http().get('/v1/bookings').expect(401);
      await getBooking(h, mine.body.id, { token: 'bozuk.jeton.degeri' }).expect(401);
    });

    it('dönüş adresi izinli listede değilse 422 (açık yönlendirme engeli)', async () => {
      h = await harness();
      const res = await create(h, flightBooking(await flightOffer(h))).expect(201);
      const auth = { guest: res.body.guestAccessToken };
      for (const url of [
        'https://kotu.example.com/geri',
        'http://localhost:8081@kotu.example.com/',
        'javascript:alert(1)',
        'http://localhost:9999/',
      ]) {
        const r = await paymentSession(h, res.body.id, auth, randomUUID(), url).expect(422);
        expect(r.body.code).toBe('VALIDATION_ERROR');
      }
    });

    it('yolcu bileşimi ve TC kimlik doğrulaması 422', async () => {
      h = await harness();
      const offerId = await flightOffer(h);
      const child = {
        ...flightBooking(offerId),
        travellers: [{ ...flightBooking(offerId).travellers[0], birthDate: '2020-01-01' }],
      };
      const r = await create(h, child).expect(422);
      expect(r.body.errors[0].path).toBe('travellers.0.type');
      const tc = {
        ...flightBooking(offerId),
        travellers: [{ ...flightBooking(offerId).travellers[0], nationalId: '12345678901' }],
      };
      await create(h, tc).expect(422);
      const hotel = {
        offerId,
        guests: [{ type: 'ADULT', firstName: 'A', lastName: 'B' }],
        contact: flightBooking(offerId).contact,
      };
      await create(h, hotel).expect(422);
      await create(h, flightBooking('fo_' + '0'.repeat(32))).expect(404);
    });
  });
});
