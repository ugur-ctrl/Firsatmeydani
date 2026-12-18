/**
 * Kanonik modeli API sözleşmesine (packages/contracts/openapi.yaml) çeviren sunucular.
 * Sağlayıcı referansı (providerOfferRef) asla dışarı verilmez.
 */
import { toLocalIso, TR_TZ } from '../../common/time';
import type { DealEvaluation } from '../deal-scoring/deal-scoring';
import type {
  CanonicalFlightOffer,
  CanonicalOffer,
  CanonicalRoomOffer,
} from '../normalization/canonical.types';
import { toTry } from '../normalization/fx';
import type { OfferGroup } from '../normalization/matching';
import type { BoardType } from '../provider-adapters/adapter.types';
import { HotelDef } from '../provider-adapters/mock/reference-data';

export interface MoneyView {
  amountMinor: number;
  currency: string;
}

const m = (amountMinor: number, currency: string): MoneyView => ({ amountMinor, currency });

export const BOARD_LABELS: Record<BoardType, string> = {
  ROOM_ONLY: 'Yalnız oda',
  BED_AND_BREAKFAST: 'Oda + kahvaltı',
  HALF_BOARD: 'Yarım pansiyon',
  FULL_BOARD: 'Tam pansiyon',
  ALL_INCLUSIVE: 'Her şey dahil',
};

export function providerView(o: CanonicalOffer) {
  return { id: o.providerId, name: o.providerName, mock: o.isMock };
}

export function priceView(o: CanonicalOffer) {
  const d = o.display;
  return {
    total: m(d.totalMinor, 'TRY'),
    base: m(d.baseMinor, 'TRY'),
    taxes: m(d.taxesMinor, 'TRY'),
    fees: m(d.feesMinor, 'TRY'),
    taxesAndFeesIncluded: true as const,
    perPassenger: d.perPassenger.map((p) => ({
      type: p.type,
      count: p.count,
      unitTotal: m(p.unitTotalMinor, 'TRY'),
      total: m(p.totalMinor, 'TRY'),
    })),
    providerPrice: {
      total: m(o.price.totalMinor, o.price.currency),
      base: m(o.price.baseMinor, o.price.currency),
      taxes: m(o.price.taxesMinor, o.price.currency),
      fees: m(o.price.feesMinor, o.price.currency),
    },
    fx: d.fx,
  };
}

export function dealView(ev: DealEvaluation | undefined, unit: 'ADULT_FARE' | 'NIGHTLY_RATE') {
  if (!ev || !ev.reference) {
    return {
      status: 'CURRENT_OFFER' as const,
      verifiedDeal: false,
      label: 'Güncel teklif',
      score: null,
      discountPercent: null,
      reference: null,
      criteria: null,
    };
  }
  const r = ev.reference;
  return {
    status: ev.status,
    verifiedDeal: ev.verifiedDeal,
    label: ev.verifiedDeal ? 'Doğrulanmış fırsat' : 'Güncel teklif',
    score: ev.score,
    discountPercent: ev.discountBps / 100,
    reference: {
      price: m(r.priceMinor, r.currency),
      displayPrice: m(toTry(r.priceMinor, r.currency), 'TRY'),
      unit,
      method: r.method,
      source: r.source,
      observationCount: r.observationCount,
      distinctDays: r.distinctDays,
      windowStart: r.windowStart.toISOString(),
      windowEnd: r.windowEnd.toISOString(),
      lastObservedAt: r.lastObservedAt.toISOString(),
    },
    criteria: ev.criteria,
  };
}

function alternativesView(alts: CanonicalOffer[]) {
  return alts.map((a) => ({
    offerId: a.id,
    provider: providerView(a),
    total: m(a.display.totalMinor, 'TRY'),
    lastVerifiedAt: a.lastVerifiedAt.toISOString(),
  }));
}

export function flightView(
  o: CanonicalFlightOffer,
  ev: DealEvaluation | undefined,
  alternatives: CanonicalFlightOffer[] = [],
) {
  const first = o.segments[0];
  const last = o.segments[o.segments.length - 1];
  const deal = dealView(ev, 'ADULT_FARE');
  return {
    offerId: o.id,
    productType: 'FLIGHT' as const,
    canonicalKey: o.canonicalKey,
    provider: providerView(o),
    itinerary: {
      origin: o.origin,
      destination: o.destination,
      departureAt: o.departureAt.toISOString(),
      departureLocal: toLocalIso(o.departureAt, first.departureTimeZone),
      arrivalAt: o.arrivalAt.toISOString(),
      arrivalLocal: toLocalIso(o.arrivalAt, last.arrivalTimeZone),
      durationMinutes: o.durationMinutes,
      stops: o.stops,
      segments: o.segments.map((s) => ({
        carrierCode: s.carrierCode,
        carrierName: s.carrierName,
        flightNumber: s.flightNumber,
        origin: s.origin,
        destination: s.destination,
        departureAt: s.departureAt.toISOString(),
        departureLocal: toLocalIso(s.departureAt, s.departureTimeZone),
        departureTimeZone: s.departureTimeZone,
        arrivalAt: s.arrivalAt.toISOString(),
        arrivalLocal: toLocalIso(s.arrivalAt, s.arrivalTimeZone),
        arrivalTimeZone: s.arrivalTimeZone,
        durationMinutes: s.durationMinutes,
      })),
    },
    fare: {
      cabin: o.cabin,
      fareFamily: o.fareFamily,
      baggage: o.baggage,
      refundability: o.refundability,
      refundPenaltyPercent: o.refundRules.refundPenaltyPercent,
      changeable: o.refundRules.changeable,
      changePenaltyPercent: o.refundRules.changePenaltyPercent,
    },
    passengers: o.passengers,
    price: priceView(o),
    seatsLeft: o.inventory,
    lastVerifiedAt: o.lastVerifiedAt.toISOString(),
    expiresAt: o.expiresAt.toISOString(),
    alternatives: alternativesView(alternatives),
    deal,
  };
}

export function roomView(
  o: CanonicalRoomOffer,
  ev: DealEvaluation | undefined,
  alternatives: CanonicalRoomOffer[] = [],
) {
  const deal = dealView(ev, 'NIGHTLY_RATE');
  const until = o.cancellation.freeCancellationUntil;
  return {
    offerId: o.id,
    productType: 'HOTEL' as const,
    canonicalKey: o.canonicalKey,
    hotelId: o.hotelId,
    provider: providerView(o),
    room: { code: o.roomTypeCode, name: o.roomName },
    board: o.board,
    boardLabel: BOARD_LABELS[o.board],
    stay: { checkIn: o.checkIn, checkOut: o.checkOut, nights: o.nights },
    occupancy: o.occupancy,
    cancellation: {
      refundability: o.refundability,
      freeCancellationUntil: until?.toISOString() ?? null,
      freeCancellationUntilLocal: until ? toLocalIso(until, TR_TZ) : null,
      penaltyPercent: o.cancellation.penaltyPercent,
    },
    price: priceView(o),
    nightly: m(Math.round(o.display.totalMinor / o.nights), 'TRY'),
    roomsLeft: o.inventory,
    lastVerifiedAt: o.lastVerifiedAt.toISOString(),
    expiresAt: o.expiresAt.toISOString(),
    alternatives: alternativesView(alternatives),
    deal,
  };
}

export function hotelView(h: HotelDef) {
  return {
    id: h.id,
    name: h.name,
    city: h.city,
    regionCode: h.regionCode,
    stars: h.stars,
    amenities: h.amenities,
    location: { latitude: h.lat, longitude: h.lon },
    mock: true,
  };
}

export function flightGroupView(
  g: OfferGroup<CanonicalFlightOffer>,
  ev: DealEvaluation | undefined,
) {
  return flightView(g.best, ev, g.alternatives);
}
