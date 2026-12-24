/**
 * SUNUCUSUZ arama/teklif/fırsat katmanı (`EXPO_PUBLIC_CATALOG_API=mock`; TestFlight iç testi).
 *
 * `CatalogApi` sözleşmesini cihaz içinde uygular; ağ isteği yapmaz. Veri kurgusaldır ve deterministiktir:
 * teklif kimliği (32 hex) aramanın kendisini taşır, bu yüzden favoriler ve rezervasyon adımları uygulama
 * yeniden açılınca da çalışır. "Doğrulanmış fırsat", aynı fiyat modelinin önceki 30 gündeki değerlerinin
 * ortancasıyla karşılaştırılarak hesaplanır; elle yazılmış indirim yoktur.
 */
import {
  ApiError,
  type CatalogApi,
  type DealInfo,
  type DealItem,
  type FlightResult,
  type HotelGroup,
  type HotelSummary,
  type Money,
  type OfferDetail,
  type PriceView,
  type RoomResult,
  type SearchMeta,
  type Segment,
} from '@firsatmeydani/api-client';
import { cityOf } from '@/data/airports';
import { tr } from '@/i18n/tr';
import {
  BOARDS,
  BUSY,
  CARRIERS,
  COAST_SEASON,
  FARES,
  HOTELS,
  PEAKS,
  PLACES,
  PLACE_CODES,
  SLOTS,
  SLOT_FACTORS,
  type Hotel,
  type Zone,
} from './catalogData';

const MIN = 60_000;
const DAY = 86_400_000;
const VALID_MS = 15 * MIN;
const FLIGHT_PROVIDER = { id: 'mock-ucus-a', name: 'Deneme Uçuş Sağlayıcısı', mock: true };
const HOTEL_PROVIDER = { id: 'mock-otel-a', name: 'Deneme Otel Sağlayıcısı', mock: true };

/* ------------------------------ Yardımcılar ------------------------------ */

const money = (amountMinor: number): Money => ({ amountMinor, currency: 'TRY' });
const dayNo = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY);
const isoDay = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const iso = (t: number) => new Date(t).toISOString();

/** Aynı girdi → aynı sayı, [0, 1). FNV-1a + karıştırma; güvenlik amaçlı değildir. */
function unit(...parts: (string | number)[]): number {
  let h = 0x811c9dc5;
  for (const c of parts.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x1_0000_0000;
}
const pick = (lo: number, hi: number, ...p: (string | number)[]) =>
  lo + Math.floor(unit(...p) * (hi - lo + 1));

function lastSunday(year: number, month: number): number {
  const d = new Date(Date.UTC(year, month + 1, 0));
  return d.getTime() - d.getUTCDay() * DAY + 60 * MIN; // 01:00 UTC
}
/** Ofset (dakika). Intl'e bağlı değildir: iOS'taki Hermes'te aynı sonucu verir. */
function offset(zone: Zone, t: number): number {
  if (zone === 'TR') return 180;
  if (zone === 'AE') return 240;
  const y = new Date(t).getUTCFullYear();
  return t >= lastSunday(y, 2) && t < lastSunday(y, 9) ? 120 : 60;
}
function localIso(t: number, zone: Zone): string {
  const o = offset(zone, t);
  return `${iso(t + o * MIN).slice(0, 19)}+0${o / 60}:00`;
}
/** Yerel gün + dakika → an. Uçuş saatleri yaz saati geçiş anına (gece) denk gelmez. */
const zoned = (day: number, minute: number, zone: Zone) => {
  const naive = day * DAY + minute * MIN;
  return naive - offset(zone, naive) * MIN;
};

function km(a: string, b: string): number {
  const [la1, lo1] = PLACES[a]!;
  const [la2, lo2] = PLACES[b]!;
  const r = Math.PI / 180;
  const h =
    Math.sin(((la2 - la1) * r) / 2) ** 2 +
    Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((lo2 - lo1) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function problem(status: number, code: string, title: string): ApiError {
  return new ApiError(status, { type: 'about:blank', title, status, code });
}
const notFound = () => problem(404, 'OFFER_NOT_FOUND', 'Teklif bulunamadı');

/* ----------------------- Teklif kimliği ↔ parametreler ------------------- */

interface FlightKey {
  from: number;
  to: number;
  day: number;
  carrier: number;
  slot: number;
  fare: number;
  adults: number;
  children: number;
  infants: number;
}
interface RoomKey {
  hotel: number;
  room: number;
  board: number;
  flexible: boolean;
  day: number;
  nights: number;
  adults: number;
  childAges: number[];
}

const byte = (n: number) => n.toString(16).padStart(2, '0');
const checksum = (body: string) =>
  Math.floor(unit(body, 'kimlik') * 0x1_0000_0000)
    .toString(16)
    .padStart(8, '0');

function encode(prefix: 'fo' | 'ro', bytes: number[]): string {
  const body = bytes.map(byte).join('').padEnd(24, '0');
  return `${prefix}_${body}${checksum(body)}`;
}
function decode(id: string): { prefix: string; b: number[] } | null {
  const m = /^(fo|ro)_([0-9a-f]{24})([0-9a-f]{8})$/.exec(id);
  if (!m || checksum(m[2]!) !== m[3]) return null;
  return { prefix: m[1]!, b: m[2]!.match(/../g)!.map((x) => parseInt(x, 16)) };
}

const flightId = (k: FlightKey) =>
  encode('fo', [
    k.from,
    k.to,
    k.day >> 8,
    k.day & 255,
    k.carrier,
    k.slot,
    k.fare,
    k.adults,
    k.children,
    k.infants,
  ]);
/** Çocuk yaşı başına 1 bayt (yaş + 1; 0 = yok), en çok 4 çocuk. */
const roomId = (k: RoomKey) =>
  encode('ro', [
    k.hotel,
    (k.room << 4) | (k.board << 1) | (k.flexible ? 1 : 0),
    k.day >> 8,
    k.day & 255,
    k.nights,
    k.adults,
    ...k.childAges.map((a) => a + 1),
  ]);

/* ------------------------------ Fiyat modeli ----------------------------- */

interface PaxPrice {
  type: 'ADT' | 'CHD' | 'INF';
  count: number;
  base: number;
  tax: number;
  fee: number;
}
const paxUnit = (p: PaxPrice) => p.base + p.tax + p.fee;

function priceView(per: PaxPrice[], perPassenger: boolean): PriceView {
  const sum = (f: (p: PaxPrice) => number) => money(per.reduce((s, p) => s + f(p) * p.count, 0));
  const parts = {
    total: sum(paxUnit),
    base: sum((p) => p.base),
    taxes: sum((p) => p.tax),
    fees: sum((p) => p.fee),
  };
  return {
    ...parts,
    taxesAndFeesIncluded: true,
    perPassenger: perPassenger
      ? per.map((p) => ({
          type: p.type,
          count: p.count,
          unitTotal: money(paxUnit(p)),
          total: money(paxUnit(p) * p.count),
        }))
      : [],
    providerPrice: parts,
    fx: null,
  };
}

/** Fiyatın gözlem gününe bağlı kısmı: küçük oynama ve ara sıra kampanya. */
const drift = (id: string, seen: number, amp: number) =>
  (1 - amp + unit(id, seen, 'oynama') * 2 * amp) * (unit(id, seen, 'kampanya') < 0.12 ? 0.7 : 1);

/** Bayram, yılbaşı ve yarıyıl yoğunluğu (gün → çarpan). */
const PEAK_DAYS = PEAKS.map(([a, b, k]) => [dayNo(a), dayNo(b), k] as const);
const peak = (day: number) => PEAK_DAYS.find(([a, b]) => day >= a && day <= b)?.[2] ?? 1;
/** 0 = Pazar */
const weekday = (day: number) => new Date(day * DAY).getUTCDay();
const FLIGHT_WEEK = [1.12, 1.04, 0.93, 0.92, 1, 1.14, 0.97];
const month = (day: number) => new Date(day * DAY).getUTCMonth();

/** Aynı ürünün, yolcu sayısından bağımsız anahtarı: 1 ve 3 kişilik aramada aynı uçuş aynı fiyattır. */
const flightProduct = (k: FlightKey) =>
  ['u', k.from, k.to, k.day, k.carrier, k.slot, k.fare].join('.');

/**
 * Gözlem gününden bağımsız kısım bir kez hesaplanır: fırsat karşılaştırması her teklif için 30 gün fiyatı
 * ister, telefonda (JIT'siz Hermes) her gün için güzergâhı yeniden kurmak yavaş kalır.
 */
function flightPricer(k: FlightKey): (seen: number, factor: number) => PaxPrice[] {
  const [a, b] = [PLACE_CODES[k.from]!, PLACE_CODES[k.to]!];
  const domestic = PLACES[a]![2] === 'TR' && PLACES[b]![2] === 'TR';
  const { hub } = CARRIERS[k.carrier]!;
  const legs = a === hub || b === hub ? 1 : 2;
  const product = flightProduct(k);
  const fixed =
    (domestic ? 650 + 1.6 * km(a, b) : 1900 + 2.1 * km(a, b)) *
    FARES[k.fare]!.multiplier *
    SLOT_FACTORS[k.slot]! *
    FLIGHT_WEEK[weekday(k.day)]! *
    (month(k.day) >= 5 && month(k.day) <= 8 ? 1.2 : 1) *
    peak(k.day) *
    (legs > 1 ? 0.85 : 1);
  return (seen, factor) => flightPax(k, { domestic, legs, product, fixed }, seen, factor);
}

function flightPax(
  k: FlightKey,
  {
    domestic,
    legs,
    product,
    fixed,
  }: { domestic: boolean; legs: number; product: string; fixed: number },
  seen: number,
  factor: number,
): PaxPrice[] {
  const d = k.day - seen;
  const demand = d < 3 ? 1.45 : d < 7 ? 1.25 : d < 14 ? 1.1 : d < 30 ? 1 : 0.95;
  const raw = fixed * demand * drift(product, seen, 0.06) * factor;
  const adult = Math.round(raw / 10) * 1000;
  const tax = (base: number) =>
    domestic ? Math.round(base * 0.18) + 12_000 * legs : Math.round(base * 0.09) + 95_000 * legs;
  const child = Math.round((adult * 0.75) / 100) * 100;
  const all: PaxPrice[] = [
    { type: 'ADT', count: k.adults, base: adult, tax: tax(adult), fee: 4990 },
    { type: 'CHD', count: k.children, base: child, tax: tax(child), fee: 4990 },
    {
      type: 'INF',
      count: k.infants,
      base: Math.round((adult * 0.1) / 100) * 100,
      tax: (domestic ? 6000 : 30_000) * legs,
      fee: 0,
    },
  ];
  return all.filter((p) => p.count > 0);
}

const roomProduct = (k: RoomKey) => ['o', k.hotel, k.room, k.board, k.day, k.nights].join('.');

function roomPricer(k: RoomKey): (seen: number, factor: number) => PaxPrice {
  const h = HOTELS[k.hotel]!;
  const adults = k.adults + k.childAges.filter((a) => a >= 12).length;
  const kids = k.childAges.filter((a) => a >= 2 && a < 12).length;
  let nightly = h.rooms[k.room]![3] * BOARDS[k.board]!.multiplier;
  nightly *= (adults === 1 ? 0.8 : 1 + 0.35 * (adults - 2)) * (1 + 0.2 * kids);
  let total = 0;
  for (let i = 0; i < k.nights; i++) {
    const day = k.day + i;
    // Cuma ve cumartesi geceleri pahalıdır; sahilde ayrıca mevsim belirler.
    const weekend = weekday(day) >= 5 ? 1.12 : 1;
    total += nightly * weekend * peak(day) * (h.coastal ? COAST_SEASON[month(day)]! : 1);
  }
  const product = roomProduct(k);
  return (seen, factor) => {
    const d = k.day - seen;
    const demand = d < 3 ? 1.3 : d < 7 ? 1.15 : d < 21 ? 1.05 : 1;
    const base =
      Math.round(
        (total * demand * drift(product, seen, 0.05) * (k.flexible ? 1 : 0.88) * factor) / 10,
      ) * 1000;
    return { type: 'ADT', count: 1, base, tax: Math.round(base * 0.12), fee: 0 };
  };
}

/** Son 30 günün model fiyatlarıyla karşılaştırma (API'deki MEDIAN_30D kuralının cihaz içi karşılığı). */
function dealFor(
  unitAt: (seen: number) => number,
  current: number,
  today: number,
  now: number,
  unitKind: 'ADULT_FARE' | 'NIGHTLY_RATE',
): DealInfo {
  const seen = Array.from({ length: 30 }, (_, i) => unitAt(today - 1 - i)).sort((a, b) => a - b);
  const median = Math.round((seen[14]! + seen[15]!) / 2);
  const discount = Math.max(0, Math.round((1 - current / median) * 1000) / 10);
  const score = Math.min(100, Math.round(50 + discount * 1.5));
  const verified = discount >= 10 && score >= 65;
  return {
    status: verified ? 'VERIFIED_DEAL' : 'CURRENT_OFFER',
    verifiedDeal: verified,
    label: verified ? 'Doğrulanmış fırsat' : 'Güncel teklif',
    score,
    discountPercent: discount,
    reference: {
      price: money(median),
      displayPrice: money(median),
      unit: unitKind,
      method: 'MEDIAN_30D',
      source: 'INTERNAL_PRICE_OBSERVATIONS',
      observationCount: 30,
      distinctDays: 30,
      windowStart: iso(now - 30 * DAY),
      windowEnd: iso(now),
      lastObservedAt: iso(now - DAY),
    },
    criteria: {
      discountAtLeast10Percent: discount >= 10,
      scoreAtLeast65: score >= 65,
      verifiedWithin15Minutes: true,
      inventoryAvailable: true,
      referenceEvidence: true,
    },
  };
}

/* ------------------------------ Uçuş güzergâhı --------------------------- */

interface Leg {
  from: string;
  to: string;
  dep: number;
  arr: number;
  no: string;
}

function flies(carrier: number, from: string, to: string): boolean {
  const c = CARRIERS[carrier]!;
  return from !== to && !c.excludes.includes(from) && !c.excludes.includes(to);
}

/** Günlük sefer sayısı: yoğun iç hat 5, diğer iç hat 4, dış hat 2–3. */
function slotCount(from: string, to: string): number {
  if (PLACES[from]![2] !== 'TR' || PLACES[to]![2] !== 'TR')
    return 2 + pick(0, 1, from, to, 'sefer');
  const other = ['IST', 'SAW'].includes(from) ? to : from;
  return ['IST', 'SAW'].includes(from) !== ['IST', 'SAW'].includes(to) && BUSY.includes(other)
    ? 5
    : 4;
}

function legsOf(k: FlightKey): Leg[] {
  const from = PLACE_CODES[k.from]!;
  const to = PLACE_CODES[k.to]!;
  const c = CARRIERS[k.carrier]!;
  const route = [c.code, from, to, k.slot];
  const [lo, hi] = SLOTS[k.slot]!;
  const leg = (a: string, b: string, dep: number): Leg => ({
    from: a,
    to: b,
    dep,
    arr: dep + Math.round((km(a, b) / 760) * 12 + 8) * 5 * MIN,
    no: `${c.code}${pick(100, 2899, ...route, a, 'no')}`,
  });
  const start = zoned(k.day, lo + pick(0, (hi - lo) / 5, ...route, 'saat') * 5, PLACES[from]![2]);
  if (from === c.hub || to === c.hub) return [leg(from, to, start)];
  const first = leg(from, c.hub, start);
  return [first, leg(c.hub, to, first.arr + pick(14, 34, ...route, 'aktarma') * 5 * MIN)];
}

/* --------------------------------- API ----------------------------------- */

export interface MockCatalogDeps {
  now?: () => number;
  /** Yeniden doğrulamada fiyatın değişip değişmeyeceği (testte sabitlenir) */
  random?: () => number;
  /** Yükleniyor durumları telefonda da görülsün diye kısa gecikme */
  delayMs?: number;
}

export function createMockCatalogApi(deps: MockCatalogDeps = {}): CatalogApi {
  const now = deps.now ?? (() => Date.now());
  const random = deps.random ?? Math.random;
  /** Yeniden doğrulamada değişen fiyatlar (oturum boyunca). */
  const factors = new Map<string, number>();
  const soldOut = new Set<string>();

  const today = () => Math.floor((now() + 180 * MIN) / DAY);
  const wait = (signal?: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      const abort = () => reject(new ApiError(0, null, 'İptal edildi'));
      if (signal?.aborted) return abort();
      const t = setTimeout(resolve, deps.delayMs ?? 350);
      signal?.addEventListener('abort', () => {
        clearTimeout(t);
        abort();
      });
    });

  function flight(k: FlightKey): FlightResult | null {
    const legs = legsOf(k);
    const t = now();
    if (legs[0]!.dep <= t) return null;
    const offerId = flightId(k);
    const seats = pick(k.fare < 2 ? 0 : 1, 9, flightProduct(k), today(), 'koltuk');
    if (seats < k.adults + k.children || soldOut.has(offerId)) return null;
    const { multiplier: _m, ...fare } = FARES[k.fare]!;
    const factor = factors.get(offerId) ?? 1;
    const priceOn = flightPricer(k);
    const per = priceOn(today(), factor);
    const carrier = CARRIERS[k.carrier]!;
    const segments: Segment[] = legs.map((l) => ({
      carrierCode: carrier.code,
      carrierName: carrier.name,
      flightNumber: l.no,
      origin: l.from,
      destination: l.to,
      departureAt: iso(l.dep),
      departureLocal: localIso(l.dep, PLACES[l.from]![2]),
      departureTimeZone: PLACES[l.from]![3],
      arrivalAt: iso(l.arr),
      arrivalLocal: localIso(l.arr, PLACES[l.to]![2]),
      arrivalTimeZone: PLACES[l.to]![3],
      durationMinutes: (l.arr - l.dep) / MIN,
    }));
    const [first, last] = [segments[0]!, segments.at(-1)!];
    return {
      offerId,
      productType: 'FLIGHT',
      canonicalKey: flightProduct(k),
      provider: FLIGHT_PROVIDER,
      itinerary: {
        origin: first.origin,
        destination: last.destination,
        departureAt: first.departureAt,
        departureLocal: first.departureLocal,
        arrivalAt: last.arrivalAt,
        arrivalLocal: last.arrivalLocal,
        durationMinutes: (legs.at(-1)!.arr - legs[0]!.dep) / MIN,
        stops: legs.length - 1,
        segments,
      },
      fare,
      passengers: { adults: k.adults, children: k.children, infants: k.infants },
      price: priceView(per, true),
      seatsLeft: seats,
      lastVerifiedAt: iso(t),
      expiresAt: iso(t + VALID_MS),
      alternatives: [],
      deal: dealFor(
        (seen) => paxUnit(priceOn(seen, 1)[0]!),
        paxUnit(per[0]!),
        today(),
        t,
        'ADULT_FARE',
      ),
    };
  }

  function room(k: RoomKey): RoomResult | null {
    const t = now();
    const h = HOTELS[k.hotel]!;
    const [code, name, capacity] = h.rooms[k.room]!;
    if (k.adults + k.childAges.filter((a) => a >= 2).length > capacity) return null;
    if (zoned(k.day, 14 * 60, 'TR') <= t) return null;
    const freeUntil = zoned(k.day - 3, 23 * 60 + 59, 'TR');
    if (k.flexible && freeUntil <= t) return null;
    const offerId = roomId(k);
    const left = pick(0, 8, roomProduct(k), today(), 'oda');
    if (!left || soldOut.has(offerId)) return null;
    const priceOn = roomPricer(k);
    const price = priceView([priceOn(today(), factors.get(offerId) ?? 1)], false);
    const nightly = Math.round(price.total.amountMinor / k.nights);
    const b = BOARDS[k.board]!;
    return {
      offerId,
      productType: 'HOTEL',
      canonicalKey: `${roomProduct(k)}.${k.flexible ? 'e' : 'k'}`,
      hotelId: h.id,
      provider: HOTEL_PROVIDER,
      room: { code, name },
      board: b.board,
      boardLabel: b.label,
      stay: { checkIn: isoDay(k.day), checkOut: isoDay(k.day + k.nights), nights: k.nights },
      occupancy: { adults: k.adults, childAges: k.childAges },
      cancellation: {
        refundability: k.flexible ? 'REFUNDABLE' : 'NON_REFUNDABLE',
        freeCancellationUntil: k.flexible ? iso(freeUntil) : null,
        freeCancellationUntilLocal: k.flexible ? localIso(freeUntil, 'TR') : null,
        penaltyPercent: k.flexible ? 0 : 100,
      },
      price,
      nightly: money(nightly),
      roomsLeft: left,
      lastVerifiedAt: iso(t),
      expiresAt: iso(t + VALID_MS),
      alternatives: [],
      deal: dealFor(
        (seen) => Math.round(paxUnit(priceOn(seen, 1)) / k.nights),
        nightly,
        today(),
        t,
        'NIGHTLY_RATE',
      ),
    };
  }

  const hotelView = (h: Hotel): HotelSummary => ({
    id: h.id,
    name: h.name,
    city: h.city,
    regionCode: h.region,
    stars: h.stars,
    amenities: h.amenities,
    location: { latitude: h.lat, longitude: h.lon },
    mock: true,
  });

  function flights(q: Omit<FlightKey, 'carrier' | 'slot' | 'fare'>, cabin: string): FlightResult[] {
    const [from, to] = [PLACE_CODES[q.from], PLACE_CODES[q.to]];
    if (!from || !to) return [];
    const out: FlightResult[] = [];
    CARRIERS.forEach((c, carrier) => {
      if (!flies(carrier, from, to)) return;
      FARES.forEach((f, fare) => {
        if (f.cabin !== cabin || (f.cabin === 'BUSINESS' && !c.business)) return;
        SLOTS.slice(0, slotCount(from, to)).forEach((_, slot) => {
          const r = flight({ ...q, carrier, slot, fare });
          if (r) out.push(r);
        });
      });
    });
    return out;
  }

  function rooms(
    hotelIndex: number,
    q: Pick<RoomKey, 'day' | 'nights' | 'adults' | 'childAges'>,
  ): RoomResult[] {
    const h = HOTELS[hotelIndex]!;
    return h.rooms.flatMap((_, roomIndex) =>
      h.boards.flatMap((b) =>
        [true, false].flatMap((flexible) => {
          const board = BOARDS.findIndex((x) => x.board === b);
          const r = room({ ...q, hotel: hotelIndex, room: roomIndex, board, flexible });
          return r ? [r] : [];
        }),
      ),
    );
  }

  function meta(provider: typeof FLIGHT_PROVIDER, total: number, returned: number): SearchMeta {
    return {
      searchedAt: iso(now()),
      mock: true,
      notice: tr.mode.catalogNotice,
      displayCurrency: 'TRY',
      totalResults: total,
      returnedResults: returned,
      hiddenStaleCount: 0,
      invalidOfferCount: 0,
      offerMaxAgeSeconds: VALID_MS / 1000,
      fx: { source: 'MOCK_FX_TABLE', asOf: isoDay(today()), ratesToTry: {} },
      providers: [
        {
          providerId: provider.id,
          name: provider.name,
          mock: true,
          status: 'OK',
          offerCount: total,
          durationMs: 0,
          errorCode: null,
        },
      ],
    };
  }

  /** Kimliği çözer; bozuk/eski kimlik, geçmiş tarih ve tükenmiş teklif aynı 404'ü verir. */
  function find(offerId: string): OfferDetail | null {
    const d = decode(offerId);
    if (!d) return null;
    const b = d.b;
    const day = (b[2]! << 8) | b[3]!;
    if (d.prefix === 'fo') {
      const k: FlightKey = {
        from: b[0]!,
        to: b[1]!,
        day,
        carrier: b[4]!,
        slot: b[5]!,
        fare: b[6]!,
        adults: b[7]!,
        children: b[8]!,
        infants: b[9]!,
      };
      if (!CARRIERS[k.carrier] || !SLOTS[k.slot] || !FARES[k.fare]) return null;
      if (!PLACE_CODES[k.from] || !PLACE_CODES[k.to]) return null;
      const offer = flight(k);
      return (
        offer && {
          productType: 'FLIGHT',
          stale: false,
          rules: { source: 'PROVIDER', lines: tr.demoCatalog.flightRules(offer.fare) },
          offer,
        }
      );
    }
    const k: RoomKey = {
      hotel: b[0]!,
      room: b[1]! >> 4,
      board: (b[1]! >> 1) & 7,
      flexible: (b[1]! & 1) === 1,
      day,
      nights: b[4]!,
      adults: b[5]!,
      childAges: b
        .slice(6)
        .filter((x) => x > 0)
        .map((x) => x - 1),
    };
    const h = HOTELS[k.hotel];
    if (!h?.rooms[k.room] || !BOARDS[k.board]) return null;
    const offer = room(k);
    return (
      offer && {
        productType: 'HOTEL',
        stale: false,
        rules: { source: 'PROVIDER', lines: tr.demoCatalog.hotelRules(k.flexible) },
        hotel: hotelView(h),
        offer,
      }
    );
  }

  function dealItem(detail: OfferDetail): DealItem {
    const { offer } = detail;
    const deal = offer.deal;
    const common = {
      dealId: `deal_${offer.offerId.slice(3)}`,
      offerId: offer.offerId,
      productType: detail.productType,
      verifiedDeal: true as const,
      label: 'Doğrulanmış fırsat' as const,
      price: offer.price.total,
      reference: deal.reference!,
      discountPercent: deal.discountPercent!,
      score: deal.score!,
      verifiedAt: offer.lastVerifiedAt,
      expiresAt: offer.expiresAt,
    };
    const from = { providerId: offer.provider.id, provider: offer.provider };
    if (detail.productType === 'FLIGHT') {
      const { itinerary: i, fare, price } = detail.offer;
      return {
        ...common,
        unitPrice: price.perPassenger[0]!.unitTotal,
        summary: {
          productType: 'FLIGHT',
          title: `${cityOf(i.origin)} → ${cityOf(i.destination)}`,
          origin: i.origin,
          destination: i.destination,
          departureAt: i.departureAt,
          departureLocal: i.departureLocal,
          carrierName: i.segments[0]!.carrierName,
          fareFamily: fare.fareFamily,
          ...from,
          displayPrice: price.total,
        },
      };
    }
    const { hotel, offer: r } = detail;
    return {
      ...common,
      unitPrice: r.nightly,
      summary: {
        productType: 'HOTEL',
        title: hotel!.name,
        hotelId: r.hotelId,
        hotelName: hotel!.name,
        city: hotel!.city,
        regionCode: hotel!.regionCode,
        checkIn: r.stay.checkIn,
        checkOut: r.stay.checkOut,
        board: r.board,
        ...from,
        displayPrice: r.price.total,
      },
    };
  }

  return {
    async searchFlights(body, signal) {
      await wait(signal);
      const all = flights(
        {
          from: PLACE_CODES.indexOf(body.origin),
          to: PLACE_CODES.indexOf(body.destination),
          day: dayNo(body.departureDate),
          adults: body.passengers.adults,
          children: body.passengers.children ?? 0,
          infants: body.passengers.infants ?? 0,
        },
        body.cabin ?? 'ECONOMY',
      );
      const by: Record<string, (r: FlightResult) => number> = {
        PRICE: (r) => r.price.total.amountMinor,
        DURATION: (r) => r.itinerary.durationMinutes,
        DEPARTURE: (r) => Date.parse(r.itinerary.departureAt),
      };
      const key = by[body.sort ?? 'PRICE']!;
      const results = all.sort((a, b) => key(a) - key(b)).slice(0, body.limit ?? 50);
      return { meta: meta(FLIGHT_PROVIDER, all.length, results.length), results };
    },

    async searchHotels(body, signal) {
      await wait(signal);
      const day = dayNo(body.checkIn);
      const q = {
        day,
        nights: dayNo(body.checkOut) - day,
        adults: body.occupancy.adults,
        childAges: body.occupancy.childAges ?? [],
      };
      const groups: HotelGroup[] = HOTELS.flatMap((h, i) => {
        if (h.region !== body.regionCode || q.nights < 1) return [];
        const offers = rooms(i, q).sort(
          (a, b) => a.price.total.amountMinor - b.price.total.amountMinor,
        );
        return offers.length
          ? [{ hotel: hotelView(h), cheapestTotal: offers[0]!.price.total, offers }]
          : [];
      }).sort((a, b) =>
        body.sort === 'STARS'
          ? b.hotel.stars - a.hotel.stars
          : a.cheapestTotal.amountMinor - b.cheapestTotal.amountMinor,
      );
      const hotels = groups.slice(0, body.limit ?? 20);
      const count = (g: HotelGroup[]) => g.reduce((s, x) => s + x.offers.length, 0);
      return { meta: meta(HOTEL_PROVIDER, count(groups), count(hotels)), hotels };
    },

    async getOffer(offerId) {
      await wait();
      const d = find(offerId);
      if (!d) throw notFound();
      return d;
    },

    async repriceOffer(offerId) {
      await wait();
      const before = find(offerId);
      if (!before) throw notFound();
      const previousPrice = before.offer.price.total;
      const roll = random();
      if (roll < 0.03) {
        soldOut.add(offerId);
        return {
          status: 'SOLD_OUT',
          offerId,
          verifiedAt: iso(now()),
          previousPrice,
          currentPrice: null,
          difference: null,
          offer: null,
        };
      }
      if (roll < 0.15) factors.set(offerId, (factors.get(offerId) ?? 1) * 1.05);
      const offer = find(offerId) ?? before;
      const currentPrice = offer.offer.price.total;
      const diff = currentPrice.amountMinor - previousPrice.amountMinor;
      return {
        status: diff ? 'PRICE_CHANGED' : 'CONFIRMED',
        offerId,
        verifiedAt: iso(now()),
        previousPrice,
        currentPrice,
        difference: { amountMinor: diff, currency: 'TRY' },
        offer,
      };
    },

    async listDeals(query = {}) {
      await wait();
      const t0 = today();
      const found: OfferDetail[] = [];
      const adult = { adults: 1, children: 0, infants: 0 };
      if (query.type !== 'HOTEL') {
        for (const [a, b] of [
          ['IST', 'AYT'],
          ['IST', 'ADB'],
          ['SAW', 'TZX'],
          ['IST', 'BJV'],
          ['ESB', 'AYT'],
          ['IST', 'BER'],
        ] as const) {
          if (query.origin && query.origin !== a) continue;
          for (const day of [t0 + 9, t0 + 16]) {
            const best = flights(
              { from: PLACE_CODES.indexOf(a), to: PLACE_CODES.indexOf(b), day, ...adult },
              'ECONOMY',
            )
              .filter((r) => r.deal.verifiedDeal)
              .sort((x, y) => y.deal.score! - x.deal.score!)[0];
            const d = best && find(best.offerId);
            if (d) found.push(d);
          }
        }
      }
      if (query.type !== 'FLIGHT') {
        HOTELS.forEach((h, i) => {
          if (query.region && query.region !== h.region) return;
          const best = rooms(i, { day: t0 + 14, nights: 3, adults: 2, childAges: [] })
            .filter((r) => r.deal.verifiedDeal)
            .sort((x, y) => y.deal.score! - x.deal.score!)[0];
          const d = best && find(best.offerId);
          if (d) found.push(d);
        });
      }
      const deals = found
        .map(dealItem)
        .sort((a, b) => b.score - a.score)
        .slice(0, query.limit ?? 20);
      return {
        meta: {
          generatedAt: iso(now()),
          mock: true,
          notice: tr.mode.catalogNotice,
          verifyWindowMinutes: VALID_MS / MIN,
          count: deals.length,
        },
        deals,
      };
    },

    async getProvidersHealth() {
      const row = (p: typeof FLIGHT_PROVIDER, type: 'FLIGHT' | 'HOTEL') => ({
        ...p,
        type,
        status: 'up' as const,
        latencyMs: 0,
        errorCode: null,
        circuit: 'CLOSED' as const,
        capabilities: { supported: [], unsupported: [] },
      });
      return {
        checkedAt: iso(now()),
        mock: true,
        providers: [row(FLIGHT_PROVIDER, 'FLIGHT'), row(HOTEL_PROVIDER, 'HOTEL')],
      };
    },
  };
}
