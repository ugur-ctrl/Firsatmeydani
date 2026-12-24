/**
 * Gerçek PostgreSQL ile kanonik katalog (Prisma) ve uçtan uca arama → detay → reprice akışı.
 * Önkoşul: migration'lar uygulanmış olmalı (`pnpm test:integration` önce `prisma migrate deploy` çalıştırır).
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { CLOCK, FixedClock } from '../src/common/clock';
import { loadEnv } from '../src/config/env';
import { CATALOG_STORE } from '../src/modules/catalog/catalog.store';
import { PrismaCatalogStore } from '../src/modules/catalog/prisma-catalog.store';
import { PrismaService } from '../src/modules/catalog/prisma.service';
import { normalizeFlight, normalizeRoom } from '../src/modules/normalization/normalize';
import {
  createRegistry,
  PROVIDER_REGISTRY,
} from '../src/modules/provider-adapters/provider-registry';
import { generateSeedObservations } from '../prisma/seed';
import { mockSet, NOW } from './support/fixtures';
import { expectMatchesResponse } from './support/openapi';

const env = loadEnv({ ...process.env, MOCK_PROVIDER_PROFILE: 'fast' });
const providers = [
  { id: 'mock-ucus-a', name: 'Deneme Uçuş Sağlayıcısı A', type: 'FLIGHT' as const, isMock: true },
  { id: 'mock-ucus-b', name: 'Deneme Uçuş Sağlayıcısı B', type: 'FLIGHT' as const, isMock: true },
  { id: 'mock-otel-a', name: 'Deneme Otel Sağlayıcısı A', type: 'HOTEL' as const, isMock: true },
  { id: 'mock-otel-b', name: 'Deneme Otel Sağlayıcısı B', type: 'HOTEL' as const, isMock: true },
];

describe('Kanonik katalog (PostgreSQL)', () => {
  const db = new PrismaService(env.DATABASE_URL);
  const store = new PrismaCatalogStore(db);
  const clock = new FixedClock(NOW);
  const mocks = mockSet(clock);
  const tag = `itest_${randomUUID().slice(0, 8)}`;

  beforeAll(async () => {
    await store.syncReferenceData(providers);
  });
  afterAll(async () => {
    await db.priceObservation.deleteMany({ where: { comparableKey: { startsWith: tag } } });
    await db.deal.deleteMany({ where: { comparableKey: { startsWith: tag } } });
    await db.$disconnect();
  });

  it('uçuş teklifini kaydeder ve kanonik haliyle geri okur (EUR + çok yolculu)', async () => {
    const r = await mocks.ucusB.searchFlights({
      origin: 'IST',
      destination: 'BER',
      departureDate: '2027-01-15',
      cabin: 'ECONOMY',
      passengers: { adults: 2, children: 1, infants: 1 },
    });
    if (r.kind !== 'ok') throw new Error();
    const o = normalizeFlight(r.value[0], providers[1]);
    await store.saveOffers([o]);
    await store.saveOffers([o]); // upsert: tekrar yazma güvenli
    const back = await store.findOffer(o.id);
    expect(back).toEqual(o);
  });

  it('oda teklifini kaydeder ve geri okur', async () => {
    const r = await mocks.otelA.searchHotels({
      regionCode: 'IST',
      checkIn: '2027-02-01',
      checkOut: '2027-02-03',
      occupancy: { adults: 2, childAges: [4] },
    });
    if (r.kind !== 'ok') throw new Error();
    const o = normalizeRoom(r.value[0], providers[2]);
    await store.saveOffers([o]);
    expect(await store.findOffer(o.id)).toEqual(o);
  });

  it('veritabanı para bütünlüğü kısıtı: toplam ≠ taban + vergi + ücret reddedilir', async () => {
    await expect(
      db.flightOffer.create({
        data: {
          id: `fo_${tag}`,
          providerId: 'mock-ucus-a',
          providerOfferRef: tag,
          canonicalKey: tag,
          comparableKey: tag,
          origin: 'IST',
          destination: 'AYT',
          departureAt: NOW,
          arrivalAt: NOW,
          segments: [],
          cabin: 'ECONOMY',
          fareFamily: 'x',
          baggage: {},
          refundability: 'REFUNDABLE',
          refundRules: {},
          passengers: {},
          baseMinor: 100,
          taxesMinor: 10,
          feesMinor: 0,
          totalMinor: 999,
          currency: 'TRY',
          displayTotalMinor: 999,
          adultUnitMinor: 110,
          source: 'test',
          lastVerifiedAt: NOW,
          expiresAt: NOW,
        },
      }),
    ).rejects.toThrow(/flight_offer_money_chk|check constraint/i);
  });

  it('gözlemleri yazar, pencereye göre okur; fırsat ekle/listele/kaldır', async () => {
    const key = `${tag}_k1`;
    await store.recordObservations(
      Array.from({ length: 12 }, (_, i) => ({
        productType: 'FLIGHT' as const,
        canonicalKey: key,
        comparableKey: key,
        providerId: 'mock-ucus-a',
        priceMinor: 100_000 + i,
        currency: 'TRY',
        observedAt: new Date(NOW.getTime() - (i + 1) * 86_400_000 * 3),
        available: true,
        offerId: null,
      })),
    );
    const since = new Date(NOW.getTime() - 30 * 86_400_000);
    const got = (await store.findObservations([key], since)).get(key)!;
    expect(got).toHaveLength(10); // 3, 6, …, 30 gün önce (sınır dahil); 33 ve 36 gün dışarıda
    const deal = {
      id: `dl_${tag}`,
      productType: 'FLIGHT' as const,
      offerId: `fo_${tag}_deal`,
      comparableKey: key,
      currentPriceMinor: 80_000,
      referencePriceMinor: 100_000,
      currency: 'TRY',
      discountBps: 2000,
      score: 72.5,
      evidence: { method: 'MEDIAN_30D' },
      summary: {
        productType: 'FLIGHT' as const,
        title: 'T',
        origin: 'ZZZ',
        providerId: 'mock-ucus-a',
        displayPrice: { amountMinor: 80_000, currency: 'TRY' as const },
      },
      verifiedAt: NOW,
      expiresAt: new Date(NOW.getTime() + 600_000),
    };
    await store.upsertDeal(deal);
    const listed = await store.listDeals({
      origin: 'ZZZ',
      now: NOW,
      verifiedSince: new Date(NOW.getTime() - 900_000),
      limit: 5,
    });
    expect(listed).toEqual([deal]);
    await store.removeDeal(deal.offerId);
    expect(
      await store.listDeals({ origin: 'ZZZ', now: NOW, verifiedSince: since, limit: 5 }),
    ).toEqual([]);
  });
});

describe('Uçtan uca arama (PostgreSQL)', () => {
  let app: INestApplication;
  const clock = new FixedClock(NOW);
  const mocks = mockSet(clock);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule.forRoot(env)] })
      .overrideProvider(CLOCK)
      .useValue(clock)
      .overrideProvider(PROVIDER_REGISTRY)
      .useValue(createRegistry(Object.values(mocks)))
      .compile();
    app = mod.createNestApplication({ logger: false });
    configureApp(app, env);
    await app.init();
  });
  afterAll(async () => app?.close());

  it('arama → teklifler ve gözlemler DB’ye yazılır → detay → reprice', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/search/flights')
      .send({
        origin: 'ESB',
        destination: 'ADB',
        departureDate: '2027-01-21',
        passengers: { adults: 1 },
      })
      .expect(200);
    expectMatchesResponse('post', '/search/flights', 200, res.body);
    const id = res.body.results[0].offerId;
    const db = app.get(PrismaService);
    expect(await db.flightOffer.count({ where: { id } })).toBe(1);
    expect(await db.priceObservation.count({ where: { offerId: id } })).toBeGreaterThanOrEqual(1);

    const d = await request(app.getHttpServer()).get(`/v1/offers/${id}`).expect(200);
    expectMatchesResponse('get', '/offers/{offerId}', 200, d.body);

    mocks.ucusA.setBehavior({ forced: { reprice: 'DECREASE' } });
    mocks.ucusB.setBehavior({ forced: { reprice: 'DECREASE' } });
    clock.advance(60_000);
    const rp = await request(app.getHttpServer()).post(`/v1/offers/${id}/reprice`).expect(200);
    expectMatchesResponse('post', '/offers/{offerId}/reprice', 200, rp.body);
    expect(rp.body.status).toBe('PRICE_CHANGED');
    expect(rp.body.difference.amountMinor).toBeLessThan(0);
    const row = await db.flightOffer.findUniqueOrThrow({ where: { id } });
    expect(row.displayTotalMinor).toBe(rp.body.currentPrice.amountMinor);
    expect(row.lastVerifiedAt.toISOString()).toBe(rp.body.verifiedAt);
    expect(app.get(CATALOG_STORE)).toBeInstanceOf(PrismaCatalogStore);
  });
});

describe('Tohum (seed) üretimi', () => {
  it('aramayla aynı kıyas anahtarlarını, yeterli gün ve gözlemle üretir', async () => {
    const rows = await generateSeedObservations('2026-12-18');
    expect(rows.length).toBeGreaterThan(10_000);
    expect(rows.every((r) => r.offerId === null && r.available)).toBe(true);
    const clock = new FixedClock(NOW);
    const { ucusA } = mockSet(clock);
    const r = await ucusA.searchFlights({
      origin: 'IST',
      destination: 'AYT',
      departureDate: '2026-12-28',
      cabin: 'ECONOMY',
      passengers: { adults: 1, children: 0, infants: 0 },
    });
    if (r.kind !== 'ok') throw new Error();
    const key = normalizeFlight(r.value[0], providers[0]).comparableKey;
    const forKey = rows.filter((x) => x.comparableKey === key);
    expect(forKey.length).toBeGreaterThanOrEqual(10);
  }, 60_000);
});
