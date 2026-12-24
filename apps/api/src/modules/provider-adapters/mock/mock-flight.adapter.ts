import { Clock } from '../../../common/clock';
import { daysBetween, localDate, toLocalIso, TR_TZ } from '../../../common/time';
import {
  AdapterResult,
  BookRequest,
  CallContext,
  Capability,
  CancelResult,
  FlightSearchQuery,
  HoldResult,
  OfferRules,
  ok,
  PassengerMix,
  ProviderBooking,
  RawFlightOffer,
  RawPaxPrice,
  RepriceOutcome,
} from '../adapter.types';
import { ProviderError } from '../provider-error';
import { departureTimeFactor, flightDayFactor } from './demand-calendar';
import { Itinerary, itineraries, itineraryKey, ScheduledLeg } from './flight-schedule';
import { decodeRef, encodeRef, MockAdapterBase, MockBehavior, refundableAmount } from './mock-base';
import { pickInt, unit } from './prng';
import {
  AIRPORTS,
  CARRIERS,
  FARE_BRANDS,
  FareBrand,
  FareBrandDef,
  isDomestic,
} from './reference-data';

export interface MockFlightProviderConfig {
  id: string;
  name: string;
  carriers: string[];
  brands: FareBrand[];
  /** Dış hatları bu para biriminde fiyatlar (iç hat daima TRY). */
  internationalCurrency: 'TRY' | 'EUR';
  /** Sağlayıcının kendi (mock) TRY→EUR çevrim oranı. */
  mockEurRate: number;
  markupRange: [number, number];
  /** Yetişkin/çocuk başı zorunlu hizmet bedeli (kuruş). */
  serviceFeeMinor: number;
  capabilities: Capability[];
  /** Aynı tarife kodunu farklı koşulla satan varyantlar (ör. bagajsız kampanya). */
  noBagVariants: { carrier: string; brand: FareBrand }[];
}

export const MOCK_UCUS_A: MockFlightProviderConfig = {
  id: 'mock-ucus-a',
  name: 'Deneme Uçuş Sağlayıcısı A',
  carriers: ['0M', '0K', '0Y'],
  brands: ['LIGHT', 'STANDARD', 'FLEX', 'BUSINESS'],
  internationalCurrency: 'TRY',
  mockEurRate: 49.5,
  markupRange: [1, 1],
  serviceFeeMinor: 4990,
  capabilities: [
    'searchFlights',
    'reprice',
    'hold',
    'book',
    'getBooking',
    'cancel',
    'getRules',
    'health',
  ],
  noBagVariants: [],
};

export const MOCK_UCUS_B: MockFlightProviderConfig = {
  id: 'mock-ucus-b',
  name: 'Deneme Uçuş Sağlayıcısı B',
  carriers: ['0M', '0Y'],
  brands: ['LIGHT', 'STANDARD', 'BUSINESS'],
  internationalCurrency: 'EUR',
  mockEurRate: 49.5,
  markupRange: [0.95, 1.04],
  serviceFeeMinor: 0,
  // Bilinçli eksik yetenekler: hold ve getRules → `unsupported`.
  capabilities: ['searchFlights', 'reprice', 'book', 'getBooking', 'cancel', 'health'],
  noBagVariants: [{ carrier: '0Y', brand: 'STANDARD' }],
};

interface FlightRef {
  v: 1;
  p: string;
  /** [taşıyıcı, uçuş no, kalkış, varış, kalkış ms, varış ms, km] */
  s: [string, string, string, string, number, number, number][];
  b: FareBrand;
  nb: boolean;
  x: [number, number, number];
  d: string;
}

/**
 * MOCK uçuş sağlayıcısı. Fiyatlar kurgusal bir modelden (mesafe, tarife, kalkışa kalan gün,
 * gözlem günü gürültüsü, ara sıra kampanya) deterministik üretilir. Gerçek tarife değildir.
 */
export class MockFlightAdapter extends MockAdapterBase {
  readonly type = 'FLIGHT' as const;
  readonly id: string;
  readonly name: string;
  readonly capabilities: ReadonlySet<Capability>;

  constructor(
    private readonly config: MockFlightProviderConfig,
    clock: Clock,
    behavior: Partial<MockBehavior> = {},
    seed = 'firsatmeydani-mock-v1',
  ) {
    super(clock, seed, behavior);
    this.id = config.id;
    this.name = config.name;
    this.capabilities = new Set(config.capabilities);
  }

  override async searchFlights(
    q: FlightSearchQuery,
    ctx?: CallContext,
  ): Promise<AdapterResult<RawFlightOffer[]>> {
    await this.simulate('searchFlights', ctx);
    const now = this.clock.now();
    const offers: RawFlightOffer[] = [];
    const brands = this.config.brands.filter((b) => FARE_BRANDS[b].cabin === q.cabin);
    for (const carrierCode of this.config.carriers) {
      const carrier = CARRIERS[carrierCode];
      for (const it of itineraries(carrierCode, q.origin, q.destination, q.departureDate)) {
        for (const brand of brands) {
          if (brand === 'BUSINESS' && !carrier.offersBusiness) continue;
          const variants = [false];
          if (
            this.config.noBagVariants.some((v) => v.carrier === carrierCode && v.brand === brand)
          ) {
            variants.push(true);
          }
          for (const nb of variants) {
            const offer = this.build(it, brand, nb, q.passengers, q.departureDate, now);
            if (offer) offers.push(offer);
          }
        }
      }
    }
    return ok(offers);
  }

  override async reprice(ref: string, ctx?: CallContext): Promise<AdapterResult<RepriceOutcome>> {
    await this.simulate('reprice', ctx);
    const r = this.decode(ref);
    const now = this.clock.now();
    const offer = this.build(this.legsFromRef(r), r.b, r.nb, this.paxFromRef(r), r.d, now, true);
    const forced = this.behavior.forced.reprice;
    const roll = unit(this.seed, this.id, ref, now.toISOString(), 'reprice');
    if (!offer || forced === 'SOLD_OUT' || (!forced && roll < this.behavior.repriceSoldOutRate)) {
      return ok({ kind: 'sold_out' });
    }
    let factor = 1;
    if (forced === 'INCREASE') factor = 1.08;
    else if (forced === 'DECREASE') factor = 0.95;
    else if (!forced && roll < this.behavior.repriceSoldOutRate + this.behavior.repriceChangeRate) {
      factor = 1 + 0.03 + unit(ref, now.toISOString(), 'delta') * 0.09;
    }
    if (factor !== 1) {
      offer.price.perPax = offer.price.perPax.map((p) => ({
        ...p,
        baseMinor: Math.round((p.baseMinor * factor) / 100) * 100,
      }));
    }
    return ok({ kind: 'available', offer });
  }

  override getRules(ref: string, ctx?: CallContext): Promise<AdapterResult<OfferRules>> {
    if (!this.capabilities.has('getRules')) return super.getRules(ref, ctx);
    return this.simulate('getRules', ctx).then(() => {
      const r = this.decode(ref);
      const def = FARE_BRANDS[r.b];
      return ok({ refundability: def.refundability, lines: rulesText(def, r.nb) });
    });
  }

  override hold(ref: string, ctx?: CallContext): Promise<AdapterResult<HoldResult>> {
    return this.capabilities.has('hold') ? this.doHold(ref, ctx) : super.hold(ref, ctx);
  }
  override book(req: BookRequest, ctx?: CallContext): Promise<AdapterResult<ProviderBooking>> {
    return this.capabilities.has('book') ? this.doBook(req, ctx) : super.book(req, ctx);
  }
  override getBooking(ref: string, ctx?: CallContext): Promise<AdapterResult<ProviderBooking>> {
    return this.capabilities.has('getBooking')
      ? this.doGetBooking(ref, ctx)
      : super.getBooking(ref, ctx);
  }
  override cancel(
    ref: string,
    key: string,
    ctx?: CallContext,
  ): Promise<AdapterResult<CancelResult>> {
    return this.capabilities.has('cancel')
      ? this.doCancel(ref, key, ctx)
      : super.cancel(ref, key, ctx);
  }

  protected quoteForBooking(ref: string) {
    const r = this.decode(ref);
    const pax = this.paxFromRef(r);
    const o = this.build(this.legsFromRef(r), r.b, r.nb, pax, r.d, this.clock.now(), true);
    if (!o) return null;
    let base = 0;
    let taxes = 0;
    let total = 0;
    for (const p of o.price.perPax) {
      base += p.baseMinor * p.count;
      taxes += p.taxesMinor * p.count;
      total += (p.baseMinor + p.taxesMinor + p.feesMinor) * p.count;
    }
    const def = FARE_BRANDS[r.b];
    return {
      totalMinor: total,
      currency: o.price.currency,
      refundableMinor: refundableAmount(
        def.refundability,
        def.refundPenaltyPercent,
        base,
        taxes,
        total,
      ),
      paxCount: pax.adults + pax.children + pax.infants,
    };
  }

  private decode(ref: string): FlightRef {
    const r = decodeRef<FlightRef>(this.id, ref);
    if (r?.v !== 1 || r.p !== this.id || !Array.isArray(r.s) || !FARE_BRANDS[r.b]) {
      throw new ProviderError(this.id, 'NOT_FOUND', 'tanınmayan teklif referansı');
    }
    return r;
  }

  private legsFromRef(r: FlightRef): Itinerary {
    return r.s.map(([carrierCode, flightNumber, origin, destination, dep, arr, km]) => ({
      carrierCode,
      flightNumber,
      origin,
      destination,
      departureAt: new Date(dep),
      arrivalAt: new Date(arr),
      km,
    }));
  }

  private paxFromRef(r: FlightRef): PassengerMix {
    return { adults: r.x[0], children: r.x[1], infants: r.x[2] };
  }

  private build(
    it: Itinerary,
    brand: FareBrand,
    noBag: boolean,
    pax: PassengerMix,
    departureDate: string,
    now: Date,
    fresh = false,
  ): RawFlightOffer | null {
    const def = FARE_BRANDS[brand];
    const key = itineraryKey(it);
    const observedDay = localDate(now, TR_TZ);
    if (it[0].departureAt.getTime() <= now.getTime()) return null;

    // Envanter taşıyıcı düzeyindedir (sağlayıcıdan bağımsız), gözlem gününe göre değişir.
    const seatsLeft =
      brand === 'LIGHT' || brand === 'STANDARD'
        ? pickInt(0, 9, key, brand, observedDay, 'seats')
        : pickInt(1, 9, key, brand, observedDay, 'seats');
    if (seatsLeft < pax.adults + pax.children) return null;

    const domestic = it.every((l) => isDomestic(l.origin, l.destination));
    const currency = domestic ? 'TRY' : this.config.internationalCurrency;
    const adtBaseTry = this.adultBaseTry(it, def, noBag, departureDate, observedDay, key, domestic);
    const segs = it.length;
    const taxFor = (baseTry: number): number =>
      domestic
        ? Math.round(baseTry * 0.18) + 12_000 * segs
        : Math.round(baseTry * 0.09) + 95_000 * segs;
    const fee = this.config.serviceFeeMinor;

    const perPax: RawPaxPrice[] = [];
    const conv = (tryMinor: number): number =>
      currency === 'TRY' ? tryMinor : Math.round(tryMinor / this.config.mockEurRate);
    perPax.push({
      type: 'ADT',
      count: pax.adults,
      baseMinor: conv(adtBaseTry),
      taxesMinor: conv(taxFor(adtBaseTry)),
      feesMinor: conv(fee),
    });
    if (pax.children > 0) {
      const chd = Math.round((adtBaseTry * 0.75) / 100) * 100;
      perPax.push({
        type: 'CHD',
        count: pax.children,
        baseMinor: conv(chd),
        taxesMinor: conv(taxFor(chd)),
        feesMinor: conv(fee),
      });
    }
    if (pax.infants > 0) {
      const inf = Math.round((adtBaseTry * 0.1) / 100) * 100;
      perPax.push({
        type: 'INF',
        count: pax.infants,
        baseMinor: conv(inf),
        taxesMinor: conv((domestic ? 6_000 : 30_000) * segs),
        feesMinor: 0,
      });
    }

    // Sağlayıcı önbelleğinden eski fiyat (stale) simülasyonu.
    let pricedAt = now;
    if (
      !fresh &&
      unit(this.seed, this.id, key, brand, observedDay, now.getUTCHours(), 'stale') <
        this.behavior.staleRate
    ) {
      pricedAt = new Date(now.getTime() - pickInt(40, 120, key, brand, 'staleAge') * 60_000);
    }

    const ref: FlightRef = {
      v: 1,
      p: this.id,
      s: it.map((l) => [
        l.carrierCode,
        l.flightNumber,
        l.origin,
        l.destination,
        l.departureAt.getTime(),
        l.arrivalAt.getTime(),
        l.km,
      ]),
      b: brand,
      nb: noBag,
      x: [pax.adults, pax.children, pax.infants],
      d: departureDate,
    };
    return {
      productType: 'FLIGHT',
      providerOfferRef: encodeRef(ref),
      segments: it.map((l: ScheduledLeg) => ({
        carrierCode: l.carrierCode,
        carrierName: CARRIERS[l.carrierCode].name,
        flightNumber: l.flightNumber,
        origin: l.origin,
        destination: l.destination,
        departureAt: l.departureAt,
        arrivalAt: l.arrivalAt,
      })),
      cabin: def.cabin,
      fareBrandCode: `${it[0].carrierCode}-${brand}`,
      fareFamily: noBag ? `${def.family} (Bagajsız kampanya)` : def.family,
      baggage: { checked: noBag ? null : def.checked, cabin: def.cabinBag },
      refund: {
        refundability: def.refundability,
        refundPenaltyPercent: def.refundPenaltyPercent,
        changeable: def.changeable,
        changePenaltyPercent: def.changePenaltyPercent,
      },
      price: { currency, perPax },
      seatsLeft,
      pricedAt,
      validUntil: new Date(pricedAt.getTime() + 20 * 60_000),
    };
  }

  private adultBaseTry(
    it: Itinerary,
    def: FareBrandDef,
    noBag: boolean,
    departureDate: string,
    observedDay: string,
    key: string,
    domestic: boolean,
  ): number {
    const km = it.reduce((s, l) => s + l.km, 0);
    const connection = it.length > 1 ? 0.85 : 1;
    const days = daysBetween(observedDay, departureDate);
    const demand =
      days < 3 ? 1.45 : days < 7 ? 1.25 : days < 14 ? 1.1 : days < 30 ? 1 : days < 60 ? 0.95 : 0.92;
    const noise = 0.94 + unit(key, def.brand, observedDay, 'noise') * 0.12;
    // Kampanya: gözlem günlerinin ~%12'sinde ~%30 indirim (fırsat senaryosu).
    const promo = unit(key, def.brand, observedDay, 'promo') < 0.12 ? 0.7 : 1;
    const [lo, hi] = this.config.markupRange;
    const markup = lo + unit(this.id, key, def.brand, 'markup') * (hi - lo);
    const nb = noBag ? 0.93 : 1;
    const at = toLocalIso(it[0].departureAt, AIRPORTS[it[0].origin].timezone);
    const minute = Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16));
    const calendar = flightDayFactor(departureDate) * departureTimeFactor(minute);
    const raw = (domestic ? 650 + 1.6 * km : 1900 + 2.1 * km) * def.multiplier * calendar;
    const tl = raw * connection * demand * noise * promo * markup * nb;
    return Math.max(100, Math.round(tl / 10) * 10) * 100;
  }
}

function pct(n: number | null): string {
  return n === null ? '—' : `%${n}`;
}

export function rulesText(def: FareBrandDef, noBag: boolean): string[] {
  const lines = [
    `Tarife: ${def.family}${noBag ? ' (Bagajsız kampanya)' : ''} (kurgusal test kuralı).`,
  ];
  const checked = noBag ? null : def.checked;
  lines.push(
    checked
      ? `Kayıtlı bagaj: ${checked.pieces} parça × ${checked.weightKg} kg.`
      : 'Kayıtlı bagaj dahil değildir.',
  );
  lines.push(`Kabin bagajı: ${def.cabinBag.pieces} parça × ${def.cabinBag.weightKg} kg.`);
  if (def.refundability === 'NON_REFUNDABLE') {
    lines.push('İade edilemez; yalnız vergiler iade edilir.');
  } else {
    lines.push(`İade: taban ücretten ${pct(def.refundPenaltyPercent)} kesinti.`);
  }
  lines.push(
    def.changeable
      ? `Değişiklik: taban ücretten ${pct(def.changePenaltyPercent)} kesinti + fark.`
      : 'Değişiklik yapılamaz.',
  );
  return lines;
}
