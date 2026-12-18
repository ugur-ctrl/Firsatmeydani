import { Clock } from '../../../common/clock';
import { addDays, daysBetween, localDate, TR_TZ, zonedToUtc } from '../../../common/time';
import {
  AdapterResult,
  BoardType,
  BookRequest,
  CallContext,
  Capability,
  CancelResult,
  HotelSearchQuery,
  OfferRules,
  ok,
  ProviderBooking,
  RawRoomOffer,
  Refundability,
  RepriceOutcome,
} from '../adapter.types';
import { ProviderError } from '../provider-error';
import { decodeRef, encodeRef, MockAdapterBase, MockBehavior } from './mock-base';
import { pickInt, unit } from './prng';
import { HOTELS, HotelDef, hotelByProviderCode, RoomDef } from './reference-data';

export interface MockHotelProviderConfig {
  id: string;
  name: string;
  /** Satılan bölgeler; boşsa tümü. */
  regions: string[];
  currency: 'TRY' | 'EUR';
  mockEurRate: number;
  markupRange: [number, number];
  /** Ücretsiz iptal son günü: girişten kaç gün önce (yerel 23:59). */
  freeCancelDaysBefore: number;
  capabilities: Capability[];
}

export const MOCK_OTEL_A: MockHotelProviderConfig = {
  id: 'mock-otel-a',
  name: 'Mock Otel Sağlayıcı A',
  regions: [],
  currency: 'TRY',
  mockEurRate: 49.5,
  markupRange: [1, 1],
  freeCancelDaysBefore: 3,
  capabilities: ['searchHotels', 'reprice', 'book', 'getBooking', 'cancel', 'getRules', 'health'],
};

export const MOCK_OTEL_B: MockHotelProviderConfig = {
  id: 'mock-otel-b',
  name: 'Mock Otel Sağlayıcı B',
  regions: ['AYT', 'IST'],
  currency: 'EUR',
  mockEurRate: 49.5,
  markupRange: [0.96, 1.05],
  // Farklı iptal koşulu → A ile aynı oda bile olsa ayrı teklif olarak kalır.
  freeCancelDaysBefore: 7,
  // Bilinçli: yalnız arama/reprice/kurallar. Rezervasyon yetenekleri `unsupported`.
  capabilities: ['searchHotels', 'reprice', 'getRules', 'health'],
};

const BOARD_MULT: Record<BoardType, number> = {
  ROOM_ONLY: 1,
  BED_AND_BREAKFAST: 1.12,
  HALF_BOARD: 1.3,
  FULL_BOARD: 1.45,
  ALL_INCLUSIVE: 1.7,
};

const BOARD_TR: Record<BoardType, string> = {
  ROOM_ONLY: 'Yalnız oda',
  BED_AND_BREAKFAST: 'Oda + kahvaltı',
  HALF_BOARD: 'Yarım pansiyon',
  FULL_BOARD: 'Tam pansiyon',
  ALL_INCLUSIVE: 'Her şey dahil',
};

interface RoomRef {
  v: 1;
  p: string;
  h: string;
  r: string;
  b: BoardType;
  nr: boolean;
  ci: string;
  co: string;
  a: number;
  c: number[];
}

/** Konaklayanların kapasite hesabı: 0–1 yaş bebekler (beşik) kapasiteye sayılmaz. */
export function occupancyHeadcount(adults: number, childAges: number[]): number {
  return adults + childAges.filter((a) => a >= 2).length;
}

/**
 * MOCK otel sağlayıcısı. Kurgusal tesisler; fiyatlar sezon, pansiyon, konaklayan bileşimi ve
 * gözlem günü gürültüsünden deterministik üretilir.
 */
export class MockHotelAdapter extends MockAdapterBase {
  readonly type = 'HOTEL' as const;
  readonly id: string;
  readonly name: string;
  readonly capabilities: ReadonlySet<Capability>;

  constructor(
    private readonly config: MockHotelProviderConfig,
    clock: Clock,
    behavior: Partial<MockBehavior> = {},
    seed = 'firsatmeydani-mock-v1',
  ) {
    super(clock, seed, behavior);
    this.id = config.id;
    this.name = config.name;
    this.capabilities = new Set(config.capabilities);
  }

  override async searchHotels(
    q: HotelSearchQuery,
    ctx?: CallContext,
  ): Promise<AdapterResult<RawRoomOffer[]>> {
    await this.simulate('searchHotels', ctx);
    if (this.config.regions.length && !this.config.regions.includes(q.regionCode)) return ok([]);
    const now = this.clock.now();
    const out: RawRoomOffer[] = [];
    for (const hotel of HOTELS.filter((h) => h.regionCode === q.regionCode)) {
      if (!hotel.providerCodes[this.id]) continue;
      for (const room of hotel.rooms) {
        for (const board of hotel.boards) {
          for (const nonRef of [false, true]) {
            const o = this.build(hotel, room, board, nonRef, q, now);
            if (o) out.push(o);
          }
        }
      }
    }
    return ok(out);
  }

  override async reprice(ref: string, ctx?: CallContext): Promise<AdapterResult<RepriceOutcome>> {
    await this.simulate('reprice', ctx);
    const { hotel, room, r } = this.decode(ref);
    const now = this.clock.now();
    const q = {
      regionCode: hotel.regionCode,
      checkIn: r.ci,
      checkOut: r.co,
      occupancy: { adults: r.a, childAges: r.c },
    };
    const offer = this.build(hotel, room, r.b, r.nr, q, now, true);
    const forced = this.behavior.forced.reprice;
    const roll = unit(this.seed, this.id, ref, now.toISOString(), 'reprice');
    if (!offer || forced === 'SOLD_OUT' || (!forced && roll < this.behavior.repriceSoldOutRate)) {
      return ok({ kind: 'sold_out' });
    }
    let factor = 1;
    if (forced === 'INCREASE') factor = 1.08;
    else if (forced === 'DECREASE') factor = 0.95;
    else if (!forced && roll < this.behavior.repriceSoldOutRate + this.behavior.repriceChangeRate) {
      factor = 1.03 + unit(ref, now.toISOString(), 'delta') * 0.09;
    }
    if (factor !== 1) {
      const base = Math.round((offer.price.baseMinor * factor) / 100) * 100;
      offer.price = { ...offer.price, baseMinor: base, taxesMinor: Math.round(base * 0.12) };
    }
    return ok({ kind: 'available', offer });
  }

  override getRules(ref: string, ctx?: CallContext): Promise<AdapterResult<OfferRules>> {
    if (!this.capabilities.has('getRules')) return super.getRules(ref, ctx);
    return this.simulate('getRules', ctx).then(() => {
      const { r } = this.decode(ref);
      const lines = [`Pansiyon: ${BOARD_TR[r.b]} — mock kural metni.`];
      if (r.nr) {
        lines.push('İade edilemez fiyat: iptal veya değişiklikte ücret iadesi yapılmaz.');
      } else {
        const until = addDays(r.ci, -this.config.freeCancelDaysBefore);
        lines.push(
          `${until} 23:59 (Türkiye saati) tarihine kadar ücretsiz iptal; sonrasında toplam tutar kadar kesinti.`,
        );
      }
      lines.push('Giriş 14:00, çıkış 12:00 (yerel saat). 0–1 yaş bebekler için beşik ücretsizdir.');
      return ok({
        refundability: (r.nr ? 'NON_REFUNDABLE' : 'REFUNDABLE') as Refundability,
        lines,
      });
    });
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
    const { hotel, room, r } = this.decode(ref);
    const q = {
      regionCode: hotel.regionCode,
      checkIn: r.ci,
      checkOut: r.co,
      occupancy: { adults: r.a, childAges: r.c },
    };
    const o = this.build(hotel, room, r.b, r.nr, q, this.clock.now(), true);
    if (!o) return null;
    const total = o.price.baseMinor + o.price.taxesMinor + o.price.feesMinor;
    const now = this.clock.now();
    const free = o.cancellation.freeCancellationUntil && o.cancellation.freeCancellationUntil > now;
    return {
      totalMinor: total,
      currency: o.price.currency,
      refundableMinor: free ? total : 0,
      paxCount: r.a + r.c.length,
    };
  }

  private decode(ref: string): { hotel: HotelDef; room: RoomDef; r: RoomRef } {
    const r = decodeRef<RoomRef>(this.id, ref);
    const hotel = r?.v === 1 && r.p === this.id ? hotelByProviderCode(this.id, r.h) : undefined;
    const room = hotel?.rooms.find((x) => x.code === r.r);
    if (!hotel || !room)
      throw new ProviderError(this.id, 'NOT_FOUND', 'tanınmayan teklif referansı');
    return { hotel, room, r };
  }

  private build(
    hotel: HotelDef,
    room: RoomDef,
    board: BoardType,
    nonRef: boolean,
    q: HotelSearchQuery,
    now: Date,
    fresh = false,
  ): RawRoomOffer | null {
    const { adults, childAges } = q.occupancy;
    if (occupancyHeadcount(adults, childAges) > room.maxOccupancy) return null;
    const nights = daysBetween(q.checkIn, q.checkOut);
    const checkInAt = zonedToUtc(q.checkIn, 14 * 60, TR_TZ);
    if (nights < 1 || checkInAt <= now) return null;
    const observedDay = localDate(now, TR_TZ);
    const key = `${hotel.id}|${room.code}|${board}|${q.checkIn}|${q.checkOut}`;

    // Oda envanteri tesis düzeyinde (sağlayıcıdan bağımsız).
    const roomsLeft = pickInt(0, 8, key, observedDay, 'rooms');
    if (roomsLeft === 0) return null;

    const freeUntil = zonedToUtc(
      addDays(q.checkIn, -this.config.freeCancelDaysBefore),
      23 * 60 + 59,
      TR_TZ,
    );
    if (!nonRef && freeUntil <= now) return null; // ücretsiz iptal süresi geçmişse esnek fiyat sunulmaz

    let nightlyTry = room.nightlyTry * BOARD_MULT[board];
    // Konaklayan bileşimi: fiyat 2 yetişkin içindir.
    const teens = childAges.filter((a) => a >= 12).length;
    const kids = childAges.filter((a) => a >= 2 && a < 12).length;
    const effAdults = adults + teens;
    nightlyTry *= effAdults === 1 ? 0.8 : 1 + 0.35 * Math.max(0, effAdults - 2);
    nightlyTry *= 1 + 0.2 * kids; // 0–1 yaş ücretsiz
    let total = 0;
    for (let i = 0; i < nights; i++) {
      const day = addDays(q.checkIn, i);
      const month = Number(day.slice(5, 7));
      const season = hotel.coastal
        ? month >= 6 && month <= 9
          ? 1.35
          : month <= 2 || month === 12
            ? 0.8
            : 1
        : 1;
      total += nightlyTry * season;
    }
    const days = daysBetween(observedDay, q.checkIn);
    const demand = days < 3 ? 1.3 : days < 7 ? 1.15 : days < 21 ? 1.05 : 1;
    const noise = 0.95 + unit(key, observedDay, 'noise') * 0.1;
    const promo = unit(key, observedDay, 'promo') < 0.12 ? 0.72 : 1;
    const [lo, hi] = this.config.markupRange;
    const markup = lo + unit(this.id, key, 'markup') * (hi - lo);
    const nr = nonRef ? 0.88 : 1;
    const baseTry = Math.round((total * demand * noise * promo * markup * nr) / 10) * 10;

    const conv = (tryMinor: number): number =>
      this.config.currency === 'TRY' ? tryMinor : Math.round(tryMinor / this.config.mockEurRate);
    const baseMinor = conv(baseTry * 100);
    // Mock vergi modeli: taban üzerinden %12 (KDV + konaklama vergisi varsayımı).
    const taxesMinor = Math.round(baseMinor * 0.12);
    const feesMinor = conv(hotel.mandatoryFeeTry * 100);

    let pricedAt = now;
    if (
      !fresh &&
      unit(this.seed, this.id, key, observedDay, now.getUTCHours(), 'stale') <
        this.behavior.staleRate
    ) {
      pricedAt = new Date(now.getTime() - pickInt(40, 120, key, 'staleAge') * 60_000);
    }

    const ref: RoomRef = {
      v: 1,
      p: this.id,
      h: hotel.providerCodes[this.id],
      r: room.code,
      b: board,
      nr: nonRef,
      ci: q.checkIn,
      co: q.checkOut,
      a: adults,
      c: childAges,
    };
    return {
      productType: 'HOTEL',
      providerOfferRef: encodeRef(ref),
      providerHotelCode: hotel.providerCodes[this.id],
      roomTypeCode: room.code,
      roomName: room.name,
      board,
      checkIn: q.checkIn,
      checkOut: q.checkOut,
      occupancy: { adults, childAges: [...childAges] },
      cancellation: nonRef
        ? { refundability: 'NON_REFUNDABLE', freeCancellationUntil: null, penaltyPercent: 100 }
        : { refundability: 'REFUNDABLE', freeCancellationUntil: freeUntil, penaltyPercent: 100 },
      price: { currency: this.config.currency, baseMinor, taxesMinor, feesMinor },
      roomsLeft,
      pricedAt,
      validUntil: new Date(pricedAt.getTime() + 30 * 60_000),
    };
  }
}
