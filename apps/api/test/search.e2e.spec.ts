import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { FixedClock } from '../src/common/clock';
import type { InMemoryCatalogStore } from '../src/modules/catalog/in-memory-catalog.store';
import { buildApp } from './support/app';
import { mockSet, NOW } from './support/fixtures';
import { expectMatchesRequest, expectMatchesResponse } from './support/openapi';

const FLIGHT_REQ = {
  origin: 'IST',
  destination: 'AYT',
  departureDate: '2027-01-15',
  passengers: { adults: 2, children: 1, infants: 1 },
};
const HOTEL_REQ = {
  regionCode: 'AYT',
  checkIn: '2027-01-20',
  checkOut: '2027-01-23',
  occupancy: { adults: 2, childAges: [7, 1] },
};

describe('Arama ve teklif uçları (e2e, mock sağlayıcı, bellek içi katalog)', () => {
  let app: INestApplication;
  let store: InMemoryCatalogStore;
  let clock: FixedClock;
  let mocks: ReturnType<typeof mockSet>;

  async function start(policy = {}): Promise<void> {
    ({ app, store } = await buildApp({ clock, adapters: Object.values(mocks), policy }));
  }

  beforeEach(async () => {
    clock = new FixedClock(NOW);
    mocks = mockSet(clock);
    await start();
  });
  afterEach(async () => app?.close());

  const http = () => request(app.getHttpServer());
  const searchFlights = (body: object = FLIGHT_REQ) => http().post('/v1/search/flights').send(body);

  describe('POST /v1/search/flights', () => {
    it('başarı: şemaya uyar, mock açıkça belirtilir, toplam fiyata göre sıralı', async () => {
      expectMatchesRequest('post', '/search/flights', FLIGHT_REQ);
      const res = await searchFlights().expect(200);
      expectMatchesResponse('post', '/search/flights', 200, res.body);
      const { meta, results } = res.body;
      expect(meta.mock).toBe(true);
      expect(meta.providers.map((p: { status: string }) => p.status)).toEqual(['OK', 'OK']);
      expect(results.length).toBeGreaterThan(3);
      const totals = results.map(
        (r: { price: { total: { amountMinor: number } } }) => r.price.total.amountMinor,
      );
      expect(totals).toEqual([...totals].sort((a, b) => a - b));
      for (const r of results) {
        expect(r.provider.mock).toBe(true);
        expect(r.price.taxesAndFeesIncluded).toBe(true);
        expect(r.passengers).toEqual({ adults: 2, children: 1, infants: 1 });
        expect(r.itinerary.departureLocal).toMatch(/^2027-01-15T.*\+03:00$/);
        expect(r.deal.status).toBe('CURRENT_OFFER'); // gözlem yok → uydurma referans yok
        expect(r.deal.reference).toBeNull();
        expect(JSON.stringify(r)).not.toContain('providerOfferRef');
      }
    });

    it('eşleştirme: aynı koşul birleşir (alternatives), farklı bagaj ayrı sonuç kalır', async () => {
      const { results } = (
        await searchFlights({ ...FLIGHT_REQ, passengers: { adults: 1 } }).expect(200)
      ).body;
      expect(results.some((r: { alternatives: unknown[] }) => r.alternatives.length > 0)).toBe(
        true,
      );
      const keys = results.map((r: { canonicalKey: string }) => r.canonicalKey);
      expect(new Set(keys).size).toBe(keys.length);
      const noBag = results.find((r: { fare: { fareFamily: string } }) =>
        r.fare.fareFamily.includes('Bagajsız'),
      );
      expect(noBag.fare.baggage.checked).toBeNull();
      const std = results.find(
        (r: { itinerary: { departureAt: string }; fare: { fareFamily: string } }) =>
          r.itinerary.departureAt === noBag.itinerary.departureAt &&
          r.fare.fareFamily === 'Ekonomi Standart',
      );
      expect(std.fare.baggage.checked).toEqual({ pieces: 1, weightKg: 20 });
      expect(std.offerId).not.toBe(noBag.offerId);
    });

    it('para birimi dönüşümü: EUR fiyatlı dış hat TRY gösterilir, mock kur belirtilir', async () => {
      const res = await searchFlights({ ...FLIGHT_REQ, destination: 'BER' }).expect(200);
      expectMatchesResponse('post', '/search/flights', 200, res.body);
      const eur =
        res.body.results.find(
          (r: { provider: { id: string } }) => r.provider.id === 'mock-ucus-b',
        ) ?? res.body.results.flatMap((r: { alternatives: unknown[] }) => r.alternatives).length;
      expect(eur).toBeTruthy();
      const viaB = res.body.results.filter((r: { price: { fx: unknown } }) => r.price.fx !== null);
      expect(viaB.length).toBeGreaterThan(0);
      for (const r of viaB) {
        expect(r.price.providerPrice.total.currency).toBe('EUR');
        expect(r.price.total.currency).toBe('TRY');
        expect(r.price.fx).toMatchObject({ from: 'EUR', to: 'TRY', source: 'MOCK_FX_TABLE' });
        const p = r.price;
        expect(p.total.amountMinor).toBe(
          p.base.amountMinor + p.taxes.amountMinor + p.fees.amountMinor,
        );
      }
      expect(res.body.meta.fx.source).toBe('MOCK_FX_TABLE');
    });

    it('saat dilimi: gece yarısı sonrası sefer aranan yerel güne aittir; Berlin varışı kendi ofsetiyle', async () => {
      const res = await searchFlights({
        ...FLIGHT_REQ,
        origin: 'SAW',
        departureDate: '2027-01-10',
        sort: 'DEPARTURE',
      }).expect(200);
      const first = res.body.results[0];
      expect(first.itinerary.departureLocal).toBe('2027-01-10T00:50:00+03:00');
      expect(first.itinerary.departureAt).toBe('2027-01-09T21:50:00.000Z');
      const ber = await searchFlights({
        ...FLIGHT_REQ,
        destination: 'BER',
        departureDate: '2027-04-10',
      }).expect(200);
      expect(ber.body.results[0].itinerary.arrivalLocal).toMatch(/\+02:00$/); // Berlin yaz saati
    });

    it('çocuk/bebek kuralı: bebek sayısı yetişkini aşarsa 422 problem+json (Türkçe)', async () => {
      const res = await searchFlights({
        ...FLIGHT_REQ,
        passengers: { adults: 1, infants: 2 },
      }).expect(422);
      expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
      expectMatchesResponse('post', '/search/flights', 422, res.body);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(res.body.errors[0]).toMatchObject({ path: 'passengers.infants' });
      expect(res.body.errors[0].message).toMatch(/yetişkin/);
    });

    it('geçmiş tarih ve bozuk gövde reddedilir', async () => {
      clock.set(new Date('2026-12-18T21:30:00Z')); // TR'de 19 Aralık
      const r1 = await searchFlights({ ...FLIGHT_REQ, departureDate: '2026-12-18' }).expect(422);
      expect(r1.body.errors[0].path).toBe('departureDate');
      const r2 = await http()
        .post('/v1/search/flights')
        .set('content-type', 'application/json')
        .send('{bozuk')
        .expect(400);
      expect(r2.body.code).toBe('BAD_REQUEST');
    });

    it('zaman aşımı: yanıt vermeyen sağlayıcı aramayı bozmaz, durumu TIMEOUT', async () => {
      await app.close();
      mocks.ucusB.setBehavior({ forced: { hang: true } });
      await start({ timeoutMs: 150, retries: 1 });
      const t0 = Date.now();
      const res = await searchFlights().expect(200);
      expect(Date.now() - t0).toBeLessThan(2000);
      expectMatchesResponse('post', '/search/flights', 200, res.body);
      const b = res.body.meta.providers.find(
        (p: { providerId: string }) => p.providerId === 'mock-ucus-b',
      );
      expect(b).toMatchObject({ status: 'TIMEOUT', errorCode: 'TIMEOUT', offerCount: 0 });
      expect(res.body.results.length).toBeGreaterThan(0);
      expect(
        res.body.results.every(
          (r: { provider: { id: string } }) => r.provider.id === 'mock-ucus-a',
        ),
      ).toBe(true);
    });

    it('tüm sağlayıcılar başarısızsa 503 ALL_PROVIDERS_FAILED', async () => {
      mocks.ucusA.setBehavior({ forced: { error: 'UNAVAILABLE' } });
      mocks.ucusB.setBehavior({ forced: { error: 'UNAVAILABLE' } });
      const res = await searchFlights().expect(503);
      expectMatchesResponse('post', '/search/flights', 503, res.body);
      expect(res.body.code).toBe('ALL_PROVIDERS_FAILED');
      expect(res.body.providers).toHaveLength(2);
    });

    it('stale sonuçlar gizlenir ve sayılır', async () => {
      mocks.ucusA.setBehavior({ staleRate: 1 });
      const res = await searchFlights().expect(200);
      expect(res.body.meta.hiddenStaleCount).toBeGreaterThan(0);
      for (const r of res.body.results) {
        expect(r.provider.id).toBe('mock-ucus-b');
        expect(r.alternatives).toEqual([]);
      }
    });

    it('devre kesici: art arda hatalardan sonra sağlayıcı çağrılmadan CIRCUIT_OPEN', async () => {
      mocks.ucusB.setBehavior({ forced: { error: 'UNAVAILABLE' } });
      for (let i = 0; i < 3; i++) await searchFlights().expect(200); // 3 × (1 + 1 retry) = 6 hata ≥ 5
      const res = await searchFlights().expect(200);
      const b = res.body.meta.providers.find(
        (p: { providerId: string }) => p.providerId === 'mock-ucus-b',
      );
      expect(b.status).toBe('CIRCUIT_OPEN');
      const health = await http().get('/v1/providers/health').expect(200);
      expectMatchesResponse('get', '/providers/health', 200, health.body);
      const hb = health.body.providers.find((p: { id: string }) => p.id === 'mock-ucus-b');
      expect(hb.circuit).toBe('OPEN');
    });
  });

  describe('POST /v1/search/hotels', () => {
    it('başarı: tesis bazında gruplu, bebek ücretsiz, farklı iptal koşulu ayrı teklif', async () => {
      expectMatchesRequest('post', '/search/hotels', HOTEL_REQ);
      const res = await http().post('/v1/search/hotels').send(HOTEL_REQ).expect(200);
      expectMatchesResponse('post', '/search/hotels', 200, res.body);
      const lara = res.body.hotels.find(
        (h: { hotel: { id: string } }) => h.hotel.id === 'htl_ayt_lara_01',
      );
      expect(lara.hotel.mock).toBe(true);
      const offers = lara.offers;
      const byProvider = new Set(offers.map((o: { provider: { id: string } }) => o.provider.id));
      expect(byProvider).toEqual(new Set(['mock-otel-a', 'mock-otel-b']));
      const flexA = offers.find(
        (o: { provider: { id: string }; cancellation: { refundability: string } }) =>
          o.provider.id === 'mock-otel-a' && o.cancellation.refundability === 'REFUNDABLE',
      );
      const flexB = offers.find(
        (o: {
          provider: { id: string };
          cancellation: { refundability: string };
          room: { code: string };
        }) =>
          o.provider.id === 'mock-otel-b' &&
          o.cancellation.refundability === 'REFUNDABLE' &&
          o.room.code === flexA.room.code,
      );
      expect(flexA.cancellation.freeCancellationUntilLocal).toBe('2027-01-17T23:59:00+03:00');
      expect(flexB.cancellation.freeCancellationUntilLocal).toBe('2027-01-13T23:59:00+03:00');
      expect(flexA.canonicalKey).not.toBe(flexB.canonicalKey);
      expect(flexB.price.fx).toMatchObject({ from: 'EUR' });
      const cheapest = res.body.hotels.map(
        (h: { cheapestTotal: { amountMinor: number } }) => h.cheapestTotal.amountMinor,
      );
      expect(cheapest).toEqual([...cheapest].sort((a, b) => a - b));
    });

    it('otel kuralı ihlali 422', async () => {
      const res = await http()
        .post('/v1/search/hotels')
        .send({ ...HOTEL_REQ, occupancy: { adults: 1, childAges: [0, 1] } })
        .expect(422);
      expectMatchesResponse('post', '/search/hotels', 422, res.body);
    });
  });

  describe('teklif detayı ve reprice', () => {
    async function firstOffer(provider: string, body: object = FLIGHT_REQ): Promise<string> {
      const res = await searchFlights(body).expect(200);
      const all = res.body.results.flatMap(
        (r: {
          offerId: string;
          provider: { id: string };
          alternatives: { offerId: string; provider: { id: string } }[];
        }) => [
          { offerId: r.offerId, provider: r.provider.id },
          ...r.alternatives.map((a) => ({ offerId: a.offerId, provider: a.provider.id })),
        ],
      );
      return all.find((x: { provider: string }) => x.provider === provider).offerId;
    }

    it('GET detay: kurallar sağlayıcıdan; desteklemeyen sağlayıcıda kanonik veriden', async () => {
      const a = await firstOffer('mock-ucus-a');
      const ra = await http().get(`/v1/offers/${a}`).expect(200);
      expectMatchesResponse('get', '/offers/{offerId}', 200, ra.body);
      expect(ra.body).toMatchObject({
        productType: 'FLIGHT',
        stale: false,
        rules: { source: 'PROVIDER' },
      });
      const b = await firstOffer('mock-ucus-b');
      const rb = await http().get(`/v1/offers/${b}`).expect(200);
      expect(rb.body.rules.source).toBe('CANONICAL');
      clock.advance(16 * 60_000);
      const stale = await http().get(`/v1/offers/${a}`).expect(200);
      expect(stale.body.stale).toBe(true);
    });

    it('GET otel teklifi detayı', async () => {
      const res = await http().post('/v1/search/hotels').send(HOTEL_REQ).expect(200);
      const id = res.body.hotels[0].offers[0].offerId;
      const d = await http().get(`/v1/offers/${id}`).expect(200);
      expectMatchesResponse('get', '/offers/{offerId}', 200, d.body);
      expect(d.body.productType).toBe('HOTEL');
      expect(d.body.hotel.id).toBe(res.body.hotels[0].hotel.id);
    });

    it('bilinmeyen teklif 404 problem+json', async () => {
      const r = await http().get('/v1/offers/fo_00000000000000000000000000000000').expect(404);
      expectMatchesResponse('get', '/offers/{offerId}', 404, r.body);
      expect(r.body.code).toBe('OFFER_NOT_FOUND');
      await http().get('/v1/offers/gecersiz').expect(404);
      const unknownRoute = await http().get('/v1/yok').expect(404);
      expect(unknownRoute.body.code).toBe('NOT_FOUND');
    });

    it('reprice: CONFIRMED → PRICE_CHANGED → SOLD_OUT', async () => {
      const id = await firstOffer('mock-ucus-a');
      clock.advance(60_000);
      const same = await http().post(`/v1/offers/${id}/reprice`).expect(200);
      expectMatchesResponse('post', '/offers/{offerId}/reprice', 200, same.body);
      expect(same.body).toMatchObject({ status: 'CONFIRMED', difference: { amountMinor: 0 } });
      expect(same.body.verifiedAt).toBe(new Date(NOW.getTime() + 60_000).toISOString());

      mocks.ucusA.setBehavior({ forced: { reprice: 'INCREASE' } });
      const up = await http().post(`/v1/offers/${id}/reprice`).expect(200);
      expectMatchesResponse('post', '/offers/{offerId}/reprice', 200, up.body);
      expect(up.body.status).toBe('PRICE_CHANGED');
      expect(up.body.difference.amountMinor).toBeGreaterThan(0);
      expect(up.body.currentPrice.amountMinor).toBe(up.body.offer.offer.price.total.amountMinor);

      mocks.ucusA.setBehavior({ forced: { reprice: 'SOLD_OUT' } });
      const gone = await http().post(`/v1/offers/${id}/reprice`).expect(200);
      expectMatchesResponse('post', '/offers/{offerId}/reprice', 200, gone.body);
      expect(gone.body).toMatchObject({ status: 'SOLD_OUT', currentPrice: null, offer: null });
      expect(store.observations.some((o) => o.offerId === id && o.available === false)).toBe(true);
    });

    it('reprice sırasında sağlayıcı zaman aşımı 504 PROVIDER_TIMEOUT', async () => {
      await app.close();
      await start({ timeoutMs: 100, retries: 0 });
      const id = await firstOffer('mock-ucus-a');
      mocks.ucusA.setBehavior({ forced: { hang: true } });
      const r = await http().post(`/v1/offers/${id}/reprice`).expect(504);
      expectMatchesResponse('post', '/offers/{offerId}/reprice', 504, r.body);
      expect(r.body.code).toBe('PROVIDER_TIMEOUT');
    });
  });

  describe('fırsat puanı ve vitrin', () => {
    async function seedObservations(count: number, days: number, factor: number) {
      const res = await searchFlights({ ...FLIGHT_REQ, passengers: { adults: 1 } }).expect(200);
      const target = res.body.results.find(
        (r: { seatsLeft: number | null }) => (r.seatsLeft ?? 0) > 0,
      );
      const offer = store.offers.get(target.offerId)!;
      for (let i = 0; i < count; i++) {
        store.observations.push({
          productType: 'FLIGHT',
          canonicalKey: offer.canonicalKey,
          comparableKey: offer.comparableKey,
          providerId: offer.providerId,
          priceMinor: Math.round(offer.unitPriceMinor * factor),
          currency: offer.price.currency,
          observedAt: new Date(NOW.getTime() - (1 + (i % days)) * 86_400_000),
          available: true,
          offerId: null,
        });
      }
      return target.offerId as string;
    }

    it('referans varsa doğrulanmış fırsat; vitrinde kanıtıyla görünür; 15 dk sonra düşer', async () => {
      const id = await seedObservations(10, 5, 1.5);
      const res = await searchFlights({ ...FLIGHT_REQ, passengers: { adults: 1 } }).expect(200);
      expectMatchesResponse('post', '/search/flights', 200, res.body);
      const r = res.body.results.find((x: { offerId: string }) => x.offerId === id);
      expect(r.deal).toMatchObject({
        status: 'VERIFIED_DEAL',
        verifiedDeal: true,
        label: 'Doğrulanmış fırsat',
      });
      expect(r.deal.discountPercent).toBeCloseTo(33.33, 1);
      expect(r.deal.reference).toMatchObject({
        observationCount: 10,
        distinctDays: 5,
        method: 'MEDIAN_30D',
        unit: 'ADULT_FARE',
      });

      const deals = await http().get('/v1/deals?type=FLIGHT').expect(200);
      expectMatchesResponse('get', '/deals', 200, deals.body);
      expect(deals.body.deals.map((d: { offerId: string }) => d.offerId)).toContain(id);
      expect(deals.body.deals[0].summary.provider).toMatchObject({ mock: true });
      expect(deals.body.deals[0].summary.provider.id).toBe(deals.body.deals[0].summary.providerId);

      clock.advance(15 * 60_000 + 1);
      const later = await http().get('/v1/deals').expect(200);
      expect(later.body.deals).toEqual([]);
    });

    it('9 gözlem → güncel teklif, referans yok', async () => {
      const id = await seedObservations(9, 9, 1.5);
      const res = await searchFlights({ ...FLIGHT_REQ, passengers: { adults: 1 } }).expect(200);
      const r = res.body.results.find((x: { offerId: string }) => x.offerId === id);
      expect(r.deal).toMatchObject({
        status: 'CURRENT_OFFER',
        verifiedDeal: false,
        reference: null,
        label: 'Güncel teklif',
      });
      expect((await http().get('/v1/deals').expect(200)).body.deals).toEqual([]);
    });

    it('4 farklı gün → güncel teklif', async () => {
      const id = await seedObservations(12, 4, 1.5);
      const res = await searchFlights({ ...FLIGHT_REQ, passengers: { adults: 1 } }).expect(200);
      expect(
        res.body.results.find((x: { offerId: string }) => x.offerId === id).deal.reference,
      ).toBeNull();
    });

    it('arama sonuçları fiyat gözlemi olarak kaydedilir (aynı fiyat 15 dk içinde tekrar yazılmaz)', async () => {
      await searchFlights().expect(200);
      const n = store.observations.length;
      expect(n).toBeGreaterThan(0);
      expect(store.observations.every((o) => o.available && o.offerId)).toBe(true);
      await searchFlights().expect(200);
      expect(store.observations.length).toBe(n);
    });

    it('vitrin sorgu doğrulaması 422', async () => {
      const r = await http().get('/v1/deals?limit=500').expect(422);
      expectMatchesResponse('get', '/deals', 422, r.body);
    });
  });

  it('GET /v1/providers/health: desteklenmeyen yetenekler açıkça listelenir', async () => {
    const res = await http().get('/v1/providers/health').expect(200);
    expectMatchesResponse('get', '/providers/health', 200, res.body);
    const b = res.body.providers.find((p: { id: string }) => p.id === 'mock-ucus-b');
    expect(b.capabilities.unsupported).toEqual(
      expect.arrayContaining(['hold', 'getRules', 'searchHotels']),
    );
    expect(
      res.body.providers.every(
        (p: { mock: boolean; status: string }) => p.mock && p.status === 'up',
      ),
    ).toBe(true);
  });
});
