import type {
  DealInfo,
  FlightOfferDetail,
  FlightResult,
  HotelGroup,
  HotelOfferDetail,
  Money,
  PriceView,
  RoomResult,
} from '@firsatmeydani/api-client';

export const tl = (amountMinor: number): Money => ({ amountMinor, currency: 'TRY' });

export function price(total: number, overrides: Partial<PriceView> = {}): PriceView {
  const taxes = Math.round(total * 0.18);
  const fees = 4990;
  const base = total - taxes - fees;
  return {
    total: tl(total),
    base: tl(base),
    taxes: tl(taxes),
    fees: tl(fees),
    taxesAndFeesIncluded: true,
    perPassenger: [{ type: 'ADT', count: 1, unitTotal: tl(total), total: tl(total) }],
    providerPrice: { total: tl(total), base: tl(base), taxes: tl(taxes), fees: tl(fees) },
    fx: null,
    ...overrides,
  };
}

export const currentOffer: DealInfo = {
  status: 'CURRENT_OFFER',
  verifiedDeal: false,
  label: 'Güncel teklif',
  score: null,
  discountPercent: null,
  reference: null,
  criteria: null,
};

export const verifiedDeal: DealInfo = {
  status: 'VERIFIED_DEAL',
  verifiedDeal: true,
  label: 'Doğrulanmış fırsat',
  score: 78.5,
  discountPercent: 24.87,
  reference: {
    price: tl(320000),
    displayPrice: tl(320000),
    unit: 'ADULT_FARE',
    method: 'MEDIAN_30D',
    source: 'INTERNAL_PRICE_OBSERVATIONS',
    observationCount: 15,
    distinctDays: 12,
    windowStart: '2026-11-18T00:00:00.000Z',
    windowEnd: '2026-12-18T00:00:00.000Z',
    lastObservedAt: '2026-12-17T09:00:00.000Z',
  },
  criteria: {
    discountAtLeast10Percent: true,
    scoreAtLeast65: true,
    verifiedWithin15Minutes: true,
    inventoryAvailable: true,
    referenceEvidence: true,
  },
};

let seq = 0;
const hex = () => (++seq).toString(16).padStart(32, '0');

export function flight(
  o: {
    total?: number;
    stops?: number;
    checkedKg?: number;
    dep?: string;
    deal?: DealInfo;
    origin?: string;
    destination?: string;
    passengers?: FlightResult['passengers'];
  } = {},
): FlightResult {
  const dep = o.dep ?? '2027-01-15T08:30:00+03:00';
  const origin = o.origin ?? 'IST';
  const destination = o.destination ?? 'AYT';
  return {
    offerId: `fo_${hex()}`,
    productType: 'FLIGHT',
    canonicalKey: 'k',
    provider: { id: 'mock-ucus-a', name: 'Deneme Uçuş Sağlayıcısı A', mock: true },
    itinerary: {
      origin,
      destination,
      departureAt: '2027-01-15T05:30:00Z',
      departureLocal: dep,
      arrivalAt: '2027-01-15T06:35:00Z',
      arrivalLocal: '2027-01-15T09:35:00+03:00',
      durationMinutes: 65,
      stops: o.stops ?? 0,
      segments: [
        {
          carrierCode: '0M',
          carrierName: 'Mavi Martı Hava Yolları (Test)',
          flightNumber: '0M1234',
          origin,
          destination,
          departureAt: '2027-01-15T05:30:00Z',
          departureLocal: dep,
          departureTimeZone: 'Europe/Istanbul',
          arrivalAt: '2027-01-15T06:35:00Z',
          arrivalLocal: '2027-01-15T09:35:00+03:00',
          arrivalTimeZone: 'Europe/Istanbul',
          durationMinutes: 65,
        },
      ],
    },
    fare: {
      cabin: 'ECONOMY',
      fareFamily: 'Ekonomi Esnek',
      baggage: {
        checked: o.checkedKg ? { pieces: 1, weightKg: o.checkedKg } : null,
        cabin: { pieces: 1, weightKg: 8 },
      },
      refundability: 'REFUNDABLE',
      refundPenaltyPercent: 10,
      changeable: true,
      changePenaltyPercent: 0,
    },
    passengers: o.passengers ?? { adults: 1, children: 0, infants: 0 },
    price: price(o.total ?? 240000),
    seatsLeft: 9,
    lastVerifiedAt: '2026-12-18T09:55:00.000Z',
    expiresAt: '2026-12-18T10:25:00.000Z',
    alternatives: [],
    deal: o.deal ?? currentOffer,
  };
}

export function room(
  o: {
    total?: number;
    board?: RoomResult['board'];
    refundability?: RoomResult['cancellation']['refundability'];
    freeUntil?: string | null;
    penalty?: number;
    childAges?: number[];
    adults?: number;
  } = {},
): RoomResult {
  const freeUntil = o.freeUntil === undefined ? '2027-01-17T20:59:00.000Z' : o.freeUntil;
  return {
    offerId: `ro_${hex()}`,
    productType: 'HOTEL',
    canonicalKey: 'k',
    hotelId: 'htl_1',
    provider: { id: 'mock-otel-a', name: 'Deneme Otel Sağlayıcısı A', mock: true },
    room: { code: 'STD', name: 'Standart Oda' },
    board: o.board ?? 'BED_AND_BREAKFAST',
    boardLabel: 'Oda + kahvaltı',
    stay: { checkIn: '2027-01-20', checkOut: '2027-01-23', nights: 3 },
    occupancy: { adults: o.adults ?? 2, childAges: o.childAges ?? [] },
    cancellation: {
      refundability: o.refundability ?? 'REFUNDABLE',
      freeCancellationUntil: freeUntil,
      freeCancellationUntilLocal: freeUntil ? '2027-01-17T23:59:00+03:00' : null,
      penaltyPercent: o.penalty ?? 0,
    },
    price: price(o.total ?? 900000, { perPassenger: [] }),
    nightly: tl(Math.round((o.total ?? 900000) / 3)),
    roomsLeft: 4,
    lastVerifiedAt: '2026-12-18T09:55:00.000Z',
    expiresAt: '2026-12-18T10:25:00.000Z',
    alternatives: [],
    deal: currentOffer,
  };
}

export function hotelGroup(stars: number, offers: RoomResult[]): HotelGroup {
  return {
    hotel: {
      id: `htl_${stars}_${hex().slice(-4)}`,
      name: `Deneme Otel ${stars}* (Test)`,
      city: 'Antalya',
      regionCode: 'AYT',
      stars,
      amenities: [],
      location: { latitude: 0, longitude: 0 },
      mock: true,
    },
    cheapestTotal: offers[0]!.price.total,
    offers,
  };
}

export function flightDetail(f: FlightResult = flight()): FlightOfferDetail {
  return { productType: 'FLIGHT', stale: false, rules: null, offer: f };
}

export function hotelDetail(r: RoomResult = room()): HotelOfferDetail {
  return { productType: 'HOTEL', stale: false, rules: null, hotel: null, offer: r };
}
