import { shortHash } from '../../common/hash';
import { assertMinor } from '../../common/money';
import type { PaxType, RawFlightOffer, RawRoomOffer } from '../provider-adapters/adapter.types';
import { AIRPORTS } from '../provider-adapters/mock/reference-data';
import { hotelByProviderCode } from '../provider-adapters/mock/reference-data';
import type {
  CanonicalFlightOffer,
  CanonicalRoomOffer,
  DisplayPrice,
  PriceParts,
} from './canonical.types';
import { fxInfo, isSupportedCurrency, toTry } from './fx';

export interface ProviderInfo {
  id: string;
  name: string;
  isMock: boolean;
}

export class NormalizationError extends Error {}

function check(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new NormalizationError(msg);
}

function parts(
  currency: string,
  baseMinor: number,
  taxesMinor: number,
  feesMinor: number,
): PriceParts {
  for (const v of [baseMinor, taxesMinor, feesMinor]) assertMinor(v);
  const totalMinor = baseMinor + taxesMinor + feesMinor;
  assertMinor(totalMinor);
  return { currency, baseMinor, taxesMinor, feesMinor, totalMinor };
}

export function rebuildDisplay(
  p: PriceParts,
  perPax: { type: PaxType; count: number; unitTotalMinor: number }[],
): DisplayPrice {
  const baseMinor = toTry(p.baseMinor, p.currency);
  const taxesMinor = toTry(p.taxesMinor, p.currency);
  const feesMinor = toTry(p.feesMinor, p.currency);
  const totalMinor = baseMinor + taxesMinor + feesMinor;
  assertMinor(totalMinor);
  return {
    currency: 'TRY',
    baseMinor,
    taxesMinor,
    feesMinor,
    totalMinor,
    fx: fxInfo(p.currency),
    perPassenger: perPax.map((x) => {
      const unit = toTry(x.unitTotalMinor, p.currency);
      return { type: x.type, count: x.count, unitTotalMinor: unit, totalMinor: unit * x.count };
    }),
  };
}

/** Uçuş eşleştirme anahtarı: segmentler + kabin + tarife markası + bagaj + iade/değişiklik şartı. */
export function flightCanonicalKey(
  o: Pick<RawFlightOffer, 'segments' | 'cabin' | 'fareBrandCode' | 'baggage' | 'refund'>,
): string {
  const material = JSON.stringify({
    s: o.segments.map((s) => [
      s.flightNumber,
      s.origin,
      s.destination,
      s.departureAt.toISOString(),
    ]),
    c: o.cabin,
    f: o.fareBrandCode,
    b: [
      o.baggage.checked?.pieces ?? 0,
      o.baggage.checked?.weightKg ?? 0,
      o.baggage.cabin.pieces,
      o.baggage.cabin.weightKg,
    ],
    r: [
      o.refund.refundability,
      o.refund.refundPenaltyPercent,
      o.refund.changeable,
      o.refund.changePenaltyPercent,
    ],
  });
  return `fk_${shortHash(material)}`;
}

function ageBand(age: number): string {
  return age < 2 ? 'INF' : age < 12 ? 'CHD' : 'TEEN';
}

/** Otel eşleştirme anahtarı: tesis + oda + pansiyon + iptal koşulu + tarih + konaklayan bileşimi. */
export function roomCanonicalKey(
  hotelId: string,
  o: Pick<
    RawRoomOffer,
    'roomTypeCode' | 'board' | 'cancellation' | 'checkIn' | 'checkOut' | 'occupancy'
  >,
): string {
  const material = JSON.stringify({
    h: hotelId,
    r: o.roomTypeCode,
    b: o.board,
    x: [
      o.cancellation.refundability,
      o.cancellation.freeCancellationUntil?.toISOString() ?? null,
      o.cancellation.penaltyPercent,
    ],
    d: [o.checkIn, o.checkOut],
    o: [o.occupancy.adults, ...o.occupancy.childAges.map(ageBand).sort()],
  });
  return `hk_${shortHash(material)}`;
}

export function offerId(prefix: 'fo' | 'ro', providerId: string, ref: string): string {
  return `${prefix}_${shortHash(`${providerId}|${ref}`)}`;
}

/** Ham uçuş teklifini kanonik şemaya çevirir; tutarsız veri NormalizationError fırlatır. */
export function normalizeFlight(raw: RawFlightOffer, provider: ProviderInfo): CanonicalFlightOffer {
  check(raw.segments.length > 0, 'segment yok');
  check(
    isSupportedCurrency(raw.price.currency),
    `para birimi desteklenmiyor: ${raw.price.currency}`,
  );
  for (let i = 0; i < raw.segments.length; i++) {
    const s = raw.segments[i];
    check(
      AIRPORTS[s.origin] && AIRPORTS[s.destination],
      `bilinmeyen havalimanı: ${s.origin}/${s.destination}`,
    );
    check(s.arrivalAt > s.departureAt, 'varış kalkıştan önce');
    if (i > 0) {
      const prev = raw.segments[i - 1];
      check(prev.destination === s.origin, 'segment zinciri kopuk');
      check(s.departureAt > prev.arrivalAt, 'aktarma süresi negatif');
    }
  }
  check(raw.validUntil > raw.pricedAt, 'geçerlilik süresi tutarsız');
  const adt = raw.price.perPax.find((p) => p.type === 'ADT');
  check(adt && adt.count > 0, 'yetişkin fiyatı yok');

  let base = 0;
  let taxes = 0;
  let fees = 0;
  const pax = { adults: 0, children: 0, infants: 0 };
  for (const p of raw.price.perPax) {
    check(Number.isInteger(p.count) && p.count > 0, 'geçersiz yolcu sayısı');
    base += p.baseMinor * p.count;
    taxes += p.taxesMinor * p.count;
    fees += p.feesMinor * p.count;
    if (p.type === 'ADT') pax.adults += p.count;
    else if (p.type === 'CHD') pax.children += p.count;
    else pax.infants += p.count;
  }
  const price = parts(raw.price.currency, base, taxes, fees);
  const perPax = raw.price.perPax.map((p) => ({
    type: p.type,
    count: p.count,
    unitTotalMinor: p.baseMinor + p.taxesMinor + p.feesMinor,
  }));
  const first = raw.segments[0];
  const last = raw.segments[raw.segments.length - 1];
  const canonicalKey = flightCanonicalKey(raw);
  return {
    id: offerId('fo', provider.id, raw.providerOfferRef),
    productType: 'FLIGHT',
    providerId: provider.id,
    providerName: provider.name,
    isMock: provider.isMock,
    providerOfferRef: raw.providerOfferRef,
    canonicalKey,
    comparableKey: canonicalKey,
    origin: first.origin,
    destination: last.destination,
    departureAt: first.departureAt,
    arrivalAt: last.arrivalAt,
    durationMinutes: Math.round((last.arrivalAt.getTime() - first.departureAt.getTime()) / 60_000),
    stops: raw.segments.length - 1,
    segments: raw.segments.map((s) => ({
      ...s,
      departureTimeZone: AIRPORTS[s.origin].timezone,
      arrivalTimeZone: AIRPORTS[s.destination].timezone,
      durationMinutes: Math.round((s.arrivalAt.getTime() - s.departureAt.getTime()) / 60_000),
    })),
    cabin: raw.cabin,
    fareFamily: raw.fareFamily,
    fareBrandCode: raw.fareBrandCode,
    baggage: raw.baggage,
    refundability: raw.refund.refundability,
    refundRules: {
      refundPenaltyPercent: raw.refund.refundPenaltyPercent,
      changeable: raw.refund.changeable,
      changePenaltyPercent: raw.refund.changePenaltyPercent,
    },
    passengers: pax,
    price,
    display: rebuildDisplay(price, perPax),
    perPaxProvider: perPax,
    unitPriceMinor: adt.baseMinor + adt.taxesMinor + adt.feesMinor,
    inventory: raw.seatsLeft,
    source: provider.id,
    lastVerifiedAt: raw.pricedAt,
    expiresAt: raw.validUntil,
  };
}

/** Ham oda teklifini kanonik şemaya çevirir; tesis kanonik katalogda eşlenemezse reddedilir. */
export function normalizeRoom(raw: RawRoomOffer, provider: ProviderInfo): CanonicalRoomOffer {
  const hotel = hotelByProviderCode(provider.id, raw.providerHotelCode);
  check(hotel, `tesis eşlenemedi: ${provider.id}/${raw.providerHotelCode}`);
  check(
    isSupportedCurrency(raw.price.currency),
    `para birimi desteklenmiyor: ${raw.price.currency}`,
  );
  check(raw.checkOut > raw.checkIn, 'çıkış girişten önce');
  check(raw.validUntil > raw.pricedAt, 'geçerlilik süresi tutarsız');
  const nights = Math.round((Date.parse(raw.checkOut) - Date.parse(raw.checkIn)) / 86_400_000);
  const price = parts(
    raw.price.currency,
    raw.price.baseMinor,
    raw.price.taxesMinor,
    raw.price.feesMinor,
  );
  const canonicalKey = roomCanonicalKey(hotel.id, raw);
  return {
    id: offerId('ro', provider.id, raw.providerOfferRef),
    productType: 'HOTEL',
    providerId: provider.id,
    providerName: provider.name,
    isMock: provider.isMock,
    providerOfferRef: raw.providerOfferRef,
    canonicalKey,
    comparableKey: canonicalKey,
    hotelId: hotel.id,
    roomTypeCode: raw.roomTypeCode,
    roomName: raw.roomName,
    board: raw.board,
    checkIn: raw.checkIn,
    checkOut: raw.checkOut,
    nights,
    occupancy: raw.occupancy,
    refundability: raw.cancellation.refundability,
    cancellation: {
      freeCancellationUntil: raw.cancellation.freeCancellationUntil,
      penaltyPercent: raw.cancellation.penaltyPercent,
    },
    price,
    display: rebuildDisplay(price, []),
    unitPriceMinor: Math.round(price.totalMinor / nights),
    inventory: raw.roomsLeft,
    source: provider.id,
    lastVerifiedAt: raw.pricedAt,
    expiresAt: raw.validUntil,
  };
}
