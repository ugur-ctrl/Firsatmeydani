import { FixedClock } from '../../common/clock';
import type { RawFlightOffer } from '../provider-adapters/adapter.types';
import { MOCK_PROFILES } from '../provider-adapters/mock/mock-base';
import {
  MOCK_UCUS_A,
  MOCK_UCUS_B,
  MockFlightAdapter,
} from '../provider-adapters/mock/mock-flight.adapter';
import { toTry } from './fx';
import { compareConditions, groupOffers, isStale, sortFlightGroups } from './matching';
import { flightCanonicalKey, NormalizationError, normalizeFlight } from './normalize';

const NOW = new Date('2026-12-18T09:00:00Z');
const A = { id: 'mock-ucus-a', name: 'A', isMock: true };
const B = { id: 'mock-ucus-b', name: 'B', isMock: true };

async function raw(
  adapter: MockFlightAdapter,
  destination = 'AYT',
  adults = 1,
  children = 0,
  infants = 0,
) {
  const r = await adapter.searchFlights({
    origin: 'IST',
    destination,
    departureDate: '2027-01-15',
    cabin: 'ECONOMY',
    passengers: { adults, children, infants },
  });
  if (r.kind !== 'ok') throw new Error();
  return r.value;
}

describe('normalizasyon', () => {
  const clock = new FixedClock(NOW);
  const a = new MockFlightAdapter(MOCK_UCUS_A, clock, MOCK_PROFILES.fast);
  const b = new MockFlightAdapter(MOCK_UCUS_B, clock, MOCK_PROFILES.fast);

  it('vergiler ve zorunlu ücretler toplam fiyata dahildir', async () => {
    const [r] = await raw(a, 'AYT', 2, 1, 1);
    const o = normalizeFlight(r, A);
    const sum = r.price.perPax.reduce(
      (s, p) => s + (p.baseMinor + p.taxesMinor + p.feesMinor) * p.count,
      0,
    );
    expect(o.price.totalMinor).toBe(sum);
    expect(o.price.totalMinor).toBe(o.price.baseMinor + o.price.taxesMinor + o.price.feesMinor);
    expect(o.price.feesMinor).toBeGreaterThan(0); // A: hizmet bedeli
    expect(o.passengers).toEqual({ adults: 2, children: 1, infants: 1 });
    expect(o.display.perPassenger.map((p) => p.type)).toEqual(['ADT', 'CHD', 'INF']);
  });

  it('para birimi dönüşümü: bileşen bazında mock kurla TRY, toplam bileşenlerin toplamı', async () => {
    const [r] = await raw(b, 'BER');
    const o = normalizeFlight(r, B);
    expect(o.price.currency).toBe('EUR');
    expect(o.display.currency).toBe('TRY');
    expect(o.display.fx).toMatchObject({
      from: 'EUR',
      to: 'TRY',
      source: 'MOCK_FX_TABLE',
      rate: '49.800000',
    });
    expect(o.display.baseMinor).toBe(toTry(o.price.baseMinor, 'EUR'));
    expect(o.display.totalMinor).toBe(
      o.display.baseMinor + o.display.taxesMinor + o.display.feesMinor,
    );
    expect(toTry(10_000, 'EUR')).toBe(498_000); // 100,00 EUR → 4.980,00 TL
  });

  it('tutarsız veriyi reddeder (bilinmeyen para birimi, kopuk segment, ters zaman)', async () => {
    const [r] = await raw(a);
    expect(() => normalizeFlight({ ...r, price: { ...r.price, currency: 'XXX' } }, A)).toThrow(
      NormalizationError,
    );
    const s = r.segments[0];
    expect(() =>
      normalizeFlight({ ...r, segments: [{ ...s, arrivalAt: s.departureAt }] }, A),
    ).toThrow(NormalizationError);
    expect(() =>
      normalizeFlight(
        {
          ...r,
          segments: [
            s,
            {
              ...s,
              origin: 'ESB',
              departureAt: new Date(s.arrivalAt.getTime() + 3_600_000),
              arrivalAt: new Date(s.arrivalAt.getTime() + 7_200_000),
            },
          ],
        },
        A,
      ),
    ).toThrow(NormalizationError);
  });

  it('eşleştirme anahtarı bagaj veya iade şartı farklıysa değişir, sağlayıcıdan bağımsızdır', async () => {
    const r = (await raw(a)).find((o) => o.baggage.checked !== null)!;
    const k = flightCanonicalKey(r);
    expect(
      flightCanonicalKey({ ...r, baggage: { ...r.baggage, checked: null } } as RawFlightOffer),
    ).not.toBe(k);
    expect(
      flightCanonicalKey({
        ...r,
        refund: { ...r.refund, refundPenaltyPercent: 99 },
      } as RawFlightOffer),
    ).not.toBe(k);
    expect(flightCanonicalKey({ ...r, providerOfferRef: 'baska' } as RawFlightOffer)).toBe(k);
  });

  it('aynı uçuş + aynı koşul iki sağlayıcıda tek sonuçta birleşir; farklı koşul ayrı kalır', async () => {
    const offers = [
      ...(await raw(a)).map((r) => normalizeFlight(r, A)),
      ...(await raw(b)).map((r) => normalizeFlight(r, B)),
    ];
    const groups = groupOffers(offers);
    expect(groups.length).toBeLessThan(offers.length);
    const merged = groups.find((g) => g.alternatives.length > 0)!;
    expect(merged.best.providerId).not.toBe(merged.alternatives[0].providerId);
    expect(merged.best.display.totalMinor).toBeLessThanOrEqual(
      merged.alternatives[0].display.totalMinor,
    );
    // B'nin bagajsız kampanyası (aynı tarife kodu, farklı bagaj) A'nın standart tarifesiyle birleşmez.
    const noBag = offers.find((o) => o.fareFamily.includes('Bagajsız'))!;
    const sameFlightStd = offers.find(
      (o) =>
        o.fareBrandCode === noBag.fareBrandCode &&
        o.departureAt.getTime() === noBag.departureAt.getTime() &&
        o.baggage.checked !== null,
    )!;
    expect(sameFlightStd).toBeDefined();
    expect(noBag.canonicalKey).not.toBe(sameFlightStd.canonicalKey);
    const g = groups.find((x) => x.canonicalKey === noBag.canonicalKey)!;
    expect([g.best, ...g.alternatives].every((o) => o.baggage.checked === null)).toBe(true);
  });

  it('sıralama: toplam fiyat, eşitlikte daha iyi koşul önce', async () => {
    const offers = (await raw(a)).map((r) => normalizeFlight(r, A));
    const sorted = sortFlightGroups(groupOffers(offers), 'PRICE').map((g) => g.best);
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i].display.totalMinor).toBeGreaterThanOrEqual(sorted[i - 1].display.totalMinor);
    }
    const x = offers[0];
    const better = { ...x, refundability: 'REFUNDABLE' as const };
    const worse = { ...x, refundability: 'NON_REFUNDABLE' as const };
    expect(compareConditions(better, worse)).toBeLessThan(0);
    const byDep = sortFlightGroups(groupOffers(offers), 'DEPARTURE').map((g) =>
      g.best.departureAt.getTime(),
    );
    expect([...byDep].sort((p, q) => p - q)).toEqual(byDep);
  });

  it('stale: 15 dk’dan eski doğrulama veya süresi dolmuş teklif', () => {
    const maxAge = 15 * 60_000;
    const o = {
      lastVerifiedAt: new Date(NOW.getTime() - maxAge),
      expiresAt: new Date(NOW.getTime() + 60_000),
    };
    expect(isStale(o, NOW, maxAge)).toBe(false);
    expect(
      isStale({ ...o, lastVerifiedAt: new Date(NOW.getTime() - maxAge - 1) }, NOW, maxAge),
    ).toBe(true);
    expect(isStale({ ...o, expiresAt: NOW }, NOW, maxAge)).toBe(true);
  });
});
