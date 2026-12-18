import type { CanonicalFlightOffer, CanonicalOffer } from './canonical.types';

/**
 * Eşleştirme: aynı canonicalKey'e sahip teklifler (aynı ürün + aynı koşullar) tek sonuçta
 * birleştirilir; en ucuz (TRY toplam) ana teklif olur, diğer sağlayıcılar alternatif olarak
 * listelenir. Farklı koşullar (bagaj, iade, pansiyon, iptal) farklı anahtar üretir ve asla
 * birleştirilmez.
 */
export interface OfferGroup<T extends CanonicalOffer> {
  canonicalKey: string;
  best: T;
  alternatives: T[];
}

export function compareByPrice(a: CanonicalOffer, b: CanonicalOffer): number {
  return a.display.totalMinor - b.display.totalMinor || a.providerId.localeCompare(b.providerId);
}

export function groupOffers<T extends CanonicalOffer>(offers: T[]): OfferGroup<T>[] {
  const byKey = new Map<string, T[]>();
  for (const o of offers) {
    const list = byKey.get(o.canonicalKey) ?? [];
    list.push(o);
    byKey.set(o.canonicalKey, list);
  }
  return [...byKey.entries()].map(([canonicalKey, list]) => {
    const sorted = [...list].sort(compareByPrice);
    // Aynı sağlayıcıdan aynı anahtarda birden çok teklif gelirse yalnız en ucuzu kalır.
    const seen = new Set<string>();
    const unique = sorted.filter((o) =>
      seen.has(o.providerId) ? false : (seen.add(o.providerId), true),
    );
    return { canonicalKey, best: unique[0], alternatives: unique.slice(1) };
  });
}

const REFUND_RANK = { REFUNDABLE: 0, PARTIALLY_REFUNDABLE: 1, NON_REFUNDABLE: 2 } as const;

/** Koşul kalitesi karşılaştırması: daha esnek iade ve daha fazla bagaj önce. */
export function compareConditions(a: CanonicalOffer, b: CanonicalOffer): number {
  const r = REFUND_RANK[a.refundability] - REFUND_RANK[b.refundability];
  if (r) return r;
  if (a.productType === 'FLIGHT' && b.productType === 'FLIGHT') {
    return checkedKg(b) - checkedKg(a);
  }
  return 0;
}

function checkedKg(o: CanonicalFlightOffer): number {
  return (o.baggage.checked?.pieces ?? 0) * (o.baggage.checked?.weightKg ?? 0);
}

export type FlightSort = 'PRICE' | 'DURATION' | 'DEPARTURE';

export function sortFlightGroups(
  groups: OfferGroup<CanonicalFlightOffer>[],
  sort: FlightSort,
): OfferGroup<CanonicalFlightOffer>[] {
  const price = (a: CanonicalFlightOffer, b: CanonicalFlightOffer): number =>
    a.display.totalMinor - b.display.totalMinor;
  const dur = (a: CanonicalFlightOffer, b: CanonicalFlightOffer): number =>
    a.durationMinutes - b.durationMinutes;
  const dep = (a: CanonicalFlightOffer, b: CanonicalFlightOffer): number =>
    a.departureAt.getTime() - b.departureAt.getTime();
  const chain = {
    PRICE: [price, compareConditions, dep, dur],
    DURATION: [dur, price, compareConditions, dep],
    DEPARTURE: [dep, price, compareConditions, dur],
  }[sort];
  return [...groups].sort((ga, gb) => {
    for (const cmp of chain) {
      const d = cmp(ga.best, gb.best);
      if (d) return d;
    }
    return ga.best.id.localeCompare(gb.best.id);
  });
}

/** Stale: son doğrulama `maxAgeMs`ten eski ya da geçerlilik süresi dolmuş. */
export function isStale(
  o: Pick<CanonicalOffer, 'lastVerifiedAt' | 'expiresAt'>,
  now: Date,
  maxAgeMs: number,
): boolean {
  return (
    now.getTime() - o.lastVerifiedAt.getTime() > maxAgeMs || o.expiresAt.getTime() <= now.getTime()
  );
}
