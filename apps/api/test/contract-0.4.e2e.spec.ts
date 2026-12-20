/**
 * Sözleşme 0.4.0 küçük eklemeleri: iptal teklifi, talep listesi, X-Request-Id ve problem `requestId`.
 */
import { randomUUID } from 'node:crypto';
import {
  authHeaders,
  checkout,
  create,
  flightBooking,
  flightOffer,
  harness,
  Harness,
  hotelBooking,
  hotelOffer,
  paymentSession,
} from './support/booking';
import { expectMatchesResponse } from './support/openapi';

describe('Sözleşme 0.4.0 (e2e)', () => {
  let h: Harness;
  afterEach(async () => h?.close());

  it('iptal teklifi: ödeme öncesi ücretsiz; kesinleşmişte tahmini iade; açık talep varken iptal edilemez', async () => {
    h = await harness();
    const res = await create(h, hotelBooking(await hotelOffer(h))).expect(201);
    const auth = { guest: res.body.guestAccessToken as string };
    const url = `/v1/bookings/${res.body.id}/cancellation-quote`;

    const before = await h.http().get(url).set(authHeaders(auth)).expect(200);
    expectMatchesResponse('get', '/bookings/{bookingId}/cancellation-quote', 200, before.body);
    expect(before.body).toMatchObject({ cancellable: true, estimatedRefund: { amountMinor: 0 } });

    const ps = await paymentSession(h, res.body.id, auth).expect(201);
    await checkout(h, ps.body.id, 'success').expect(303);
    await h.driver.drain();
    const after = await h.http().get(url).set(authHeaders(auth)).expect(200);
    expectMatchesResponse('get', '/bookings/{bookingId}/cancellation-quote', 200, after.body);
    expect(after.body.cancellable).toBe(true);
    expect(after.body.estimatedRefund).toEqual(res.body.total); // ücretsiz iptal süresi içinde
    expect(after.body.policySummary).toMatch(/TR saati/);
    expect(h.data.tables.cancellations.size).toBe(0); // teklif talep oluşturmaz

    await h
      .http()
      .post(`/v1/bookings/${res.body.id}/cancellation-requests`)
      .set(authHeaders(auth))
      .set('Idempotency-Key', randomUUID())
      .send({ type: 'CHANGE', reason: 'OTHER' })
      .expect(202);
    const open = await h.http().get(url).set(authHeaders(auth)).expect(200);
    expect(open.body).toMatchObject({ cancellable: false, estimatedRefund: null });

    const list = await h
      .http()
      .get(`/v1/bookings/${res.body.id}/cancellation-requests`)
      .set(authHeaders(auth))
      .expect(200);
    expectMatchesResponse('get', '/bookings/{bookingId}/cancellation-requests', 200, list.body);
    expect(list.body.items).toHaveLength(1);

    // Başkasının rezervasyonu / kimliksiz.
    await h.http().get(url).expect(401);
    const other = await create(h, flightBooking(await flightOffer(h))).expect(201);
    await h
      .http()
      .get(url)
      .set(authHeaders({ guest: other.body.guestAccessToken }))
      .expect(404);
  });

  it('X-Request-Id: geçerli değer korunur, geçersiz değer yenilenir; problem yanıtında requestId', async () => {
    h = await harness();
    const ok = await h
      .http()
      .get('/v1/health/live')
      .set('X-Request-Id', 'istemci-istek-12345')
      .expect(200);
    expect(ok.headers['x-request-id']).toBe('istemci-istek-12345');
    const bad = await h
      .http()
      .get('/v1/health/live')
      .set('X-Request-Id', 'bad value <script>')
      .expect(200);
    expect(bad.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);

    const nf = await h
      .http()
      .get('/v1/bookings/bk_0000000000000000')
      .set('X-Request-Id', 'destek-kaydi-0001')
      .expect(401);
    expectMatchesResponse('get', '/bookings/{bookingId}', 401, nf.body);
    expect(nf.body.requestId).toBe('destek-kaydi-0001');
    expect(nf.body.instance).toBe('/v1/bookings/bk_0000000000000000?requestId=destek-kaydi-0001');
  });

  it('güvenlik başlıkları: CSP, nosniff, no-store (kimlik/rezervasyon), x-powered-by yok', async () => {
    h = await harness();
    const res = await h.http().get('/v1/bookings/bk_0000000000000000').expect(401);
    expect(res.headers['content-security-policy']).toMatch(/default-src 'none'/);
    expect(res.headers['content-security-policy']).toMatch(/frame-ancestors 'none'/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
