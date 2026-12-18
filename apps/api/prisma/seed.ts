/**
 * Tohumlu (deterministik) MOCK fiyat gözlemi üretir: popüler hat/bölgeler için son 30 günün
 * 15 gününde, mock sağlayıcıların o günkü fiyatları "geçmiş arama" gibi kaydedilir. Böylece
 * yerelde fırsat puanı ve vitrin (GET /v1/deals) gerçek bir referansla denenebilir.
 *
 * Bu veriler gerçek piyasa fiyatı DEĞİLDİR. Tohum satırları `offer_id IS NULL` ile ayırt edilir ve
 * her çalıştırmada yeniden üretilir (idempotent). Üretim veritabanında çalıştırılmaz.
 *
 * Çalıştırma: pnpm --filter @firsatmeydani/api db:seed   (DATABASE_URL tanımlı olmalı)
 */
import { FixedClock } from '../src/common/clock';
import { addDays, localDate, TR_TZ, zonedToUtc } from '../src/common/time';
import { loadEnv } from '../src/config/env';
import type { ObservationInput } from '../src/modules/catalog/catalog.store';
import { PrismaCatalogStore } from '../src/modules/catalog/prisma-catalog.store';
import { PrismaService } from '../src/modules/catalog/prisma.service';
import type { CanonicalOffer } from '../src/modules/normalization/canonical.types';
import { normalizeFlight, normalizeRoom } from '../src/modules/normalization/normalize';
import { MOCK_PROFILES } from '../src/modules/provider-adapters/mock/mock-base';
import {
  MOCK_UCUS_A,
  MOCK_UCUS_B,
  MockFlightAdapter,
} from '../src/modules/provider-adapters/mock/mock-flight.adapter';
import {
  MOCK_OTEL_A,
  MOCK_OTEL_B,
  MockHotelAdapter,
} from '../src/modules/provider-adapters/mock/mock-hotel.adapter';

export const SEED_FLIGHT_ROUTES: [string, string][] = [
  ['IST', 'AYT'],
  ['SAW', 'ADB'],
  ['IST', 'ESB'],
  ['IST', 'BER'],
];
export const SEED_HOTEL_REGIONS = ['AYT', 'IST'];
export const SEED_PAST_DAYS = Array.from({ length: 15 }, (_, i) => 2 * i + 1); // 1,3,...,29 gün önce
export const SEED_FUTURE_DATES = Array.from({ length: 14 }, (_, i) => i + 7); // bugün+7 … bugün+20

function toObservation(o: CanonicalOffer): ObservationInput {
  return {
    productType: o.productType,
    canonicalKey: o.canonicalKey,
    comparableKey: o.comparableKey,
    providerId: o.providerId,
    priceMinor: o.unitPriceMinor,
    currency: o.price.currency,
    observedAt: o.lastVerifiedAt,
    available: true,
    offerId: null,
  };
}

/** Saf üretim: verilen "bugün" için tohum gözlemleri (DB'ye dokunmaz; testlerde de kullanılır). */
export async function generateSeedObservations(today: string): Promise<ObservationInput[]> {
  const clock = new FixedClock(new Date());
  const flights = [MOCK_UCUS_A, MOCK_UCUS_B].map(
    (c) => new MockFlightAdapter(c, clock, MOCK_PROFILES.fast),
  );
  const hotels = [MOCK_OTEL_A, MOCK_OTEL_B].map(
    (c) => new MockHotelAdapter(c, clock, MOCK_PROFILES.fast),
  );
  const out: ObservationInput[] = [];
  for (const back of SEED_PAST_DAYS) {
    clock.set(zonedToUtc(addDays(today, -back), 12 * 60, TR_TZ)); // o gün 12:00 (TR)
    for (const ahead of SEED_FUTURE_DATES) {
      const date = addDays(today, ahead);
      for (const [origin, destination] of SEED_FLIGHT_ROUTES) {
        for (const a of flights) {
          const r = await a.searchFlights({
            origin,
            destination,
            departureDate: date,
            cabin: 'ECONOMY',
            passengers: { adults: 1, children: 0, infants: 0 },
          });
          if (r.kind !== 'ok') continue;
          for (const raw of r.value)
            out.push(toObservation(normalizeFlight(raw, { id: a.id, name: a.name, isMock: true })));
        }
      }
      for (const region of SEED_HOTEL_REGIONS) {
        for (const a of hotels) {
          const r = await a.searchHotels({
            regionCode: region,
            checkIn: date,
            checkOut: addDays(date, 2),
            occupancy: { adults: 2, childAges: [] },
          });
          if (r.kind !== 'ok') continue;
          for (const raw of r.value)
            out.push(toObservation(normalizeRoom(raw, { id: a.id, name: a.name, isMock: true })));
        }
      }
    }
  }
  return out;
}

async function main(): Promise<void> {
  const env = loadEnv();
  if (env.NODE_ENV === 'production') throw new Error('Tohum betiği üretimde çalıştırılamaz.');
  const db = new PrismaService(env.DATABASE_URL);
  try {
    const store = new PrismaCatalogStore(db);
    await store.syncReferenceData(
      [MOCK_UCUS_A, MOCK_UCUS_B, MOCK_OTEL_A, MOCK_OTEL_B].map((c) => ({
        id: c.id,
        name: c.name,
        type: c.id.includes('ucus') ? ('FLIGHT' as const) : ('HOTEL' as const),
        isMock: true,
      })),
    );
    const today = localDate(new Date(), TR_TZ);
    const rows = await generateSeedObservations(today);
    const removed = await db.priceObservation.deleteMany({ where: { offerId: null } });
    for (let i = 0; i < rows.length; i += 2000)
      await store.recordObservations(rows.slice(i, i + 2000));
    process.stdout.write(
      `Tohum: ${removed.count} eski tohum satırı silindi, ${rows.length} mock fiyat gözlemi yazıldı (bugün=${today}).\n`,
    );
  } finally {
    await db.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    process.stderr.write(`Tohum başarısız: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
