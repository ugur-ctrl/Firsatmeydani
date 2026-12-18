/**
 * Sağlayıcı adapter sözleşmesi (ProviderAdapters modülü).
 *
 * - Her yetenek tipli bir sonuç döner: `ok` veya `unsupported`. Desteklenmeyen yetenek istisna
 *   fırlatmaz; çağıran taraf (arama, Aşama 4 rezervasyon orkestrasyonu) dalı açıkça ele alır.
 * - Geçici/altyapısal hatalar `ProviderError` olarak fırlatılır (timeout, erişilemez, rate limit,
 *   devre açık). Bunlar dayanıklılık katmanında (retry, circuit breaker) değerlendirilir.
 * - Tutarlar kuruş cinsinden tamsayıdır; zamanlar UTC `Date`dir.
 * - Şimdilik tüm uygulamalar mock'tur (`isMock: true`). Gerçek sağlayıcı entegrasyonu yoktur.
 */

export type Capability =
  | 'searchFlights'
  | 'searchHotels'
  | 'reprice'
  | 'hold'
  | 'book'
  | 'getBooking'
  | 'cancel'
  | 'getRules'
  | 'health';

export const ALL_CAPABILITIES: readonly Capability[] = [
  'searchFlights',
  'searchHotels',
  'reprice',
  'hold',
  'book',
  'getBooking',
  'cancel',
  'getRules',
  'health',
];

/** Yan etkisiz (idempotent okuma) yetenekler: yalnız bunlarda otomatik retry yapılır. */
export const IDEMPOTENT_CAPABILITIES: ReadonlySet<Capability> = new Set<Capability>([
  'searchFlights',
  'searchHotels',
  'reprice',
  'getBooking',
  'getRules',
  'health',
]);

export type AdapterResult<T> =
  { kind: 'ok'; value: T } | { kind: 'unsupported'; capability: Capability; reason: string };

export function ok<T>(value: T): AdapterResult<T> {
  return { kind: 'ok', value };
}

export function unsupported<T>(capability: Capability, reason: string): AdapterResult<T> {
  return { kind: 'unsupported', capability, reason };
}

export interface CallContext {
  /** İptal sinyali (zaman aşımında tetiklenir). */
  signal?: AbortSignal;
}

export type ProviderType = 'FLIGHT' | 'HOTEL';
export type CabinClass = 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS';
export type Refundability = 'REFUNDABLE' | 'PARTIALLY_REFUNDABLE' | 'NON_REFUNDABLE';
export type BoardType =
  'ROOM_ONLY' | 'BED_AND_BREAKFAST' | 'HALF_BOARD' | 'FULL_BOARD' | 'ALL_INCLUSIVE';
export type PaxType = 'ADT' | 'CHD' | 'INF';

export interface PassengerMix {
  adults: number;
  /** 2–11 yaş */
  children: number;
  /** 0–1 yaş, koltuksuz (kucakta) */
  infants: number;
}

export interface FlightSearchQuery {
  origin: string;
  destination: string;
  /** Kalkış havalimanının yerel takvim günü (YYYY-MM-DD). */
  departureDate: string;
  cabin: CabinClass;
  passengers: PassengerMix;
}

export interface HotelSearchQuery {
  regionCode: string;
  checkIn: string;
  checkOut: string;
  occupancy: { adults: number; childAges: number[] };
}

export interface RawSegment {
  carrierCode: string;
  carrierName: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureAt: Date;
  arrivalAt: Date;
}

export interface Allowance {
  pieces: number;
  weightKg: number;
}

export interface RawPaxPrice {
  type: PaxType;
  count: number;
  /** Kişi başı tutarlar (kuruş). */
  baseMinor: number;
  taxesMinor: number;
  /** Zorunlu ücretler (ör. hizmet bedeli). İsteğe bağlı ek hizmetler burada yer almaz. */
  feesMinor: number;
}

export interface RawFlightOffer {
  productType: 'FLIGHT';
  providerOfferRef: string;
  segments: RawSegment[];
  cabin: CabinClass;
  /** Taşıyıcının tarife markası kodu (eşleştirmede kullanılır). */
  fareBrandCode: string;
  fareFamily: string;
  baggage: { checked: Allowance | null; cabin: Allowance };
  refund: {
    refundability: Refundability;
    /** İade kesintisi (taban ücretin yüzdesi); iade edilemezse null. */
    refundPenaltyPercent: number | null;
    changeable: boolean;
    changePenaltyPercent: number | null;
  };
  price: { currency: string; perPax: RawPaxPrice[] };
  seatsLeft: number | null;
  pricedAt: Date;
  validUntil: Date;
}

export interface RawRoomOffer {
  productType: 'HOTEL';
  providerOfferRef: string;
  /** Sağlayıcının tesis kodu; kanonik katalog bunu tesis kimliğine eşler. */
  providerHotelCode: string;
  roomTypeCode: string;
  roomName: string;
  board: BoardType;
  checkIn: string;
  checkOut: string;
  occupancy: { adults: number; childAges: number[] };
  cancellation: {
    refundability: Refundability;
    /** Bu ana kadar ücretsiz iptal; yoksa null. */
    freeCancellationUntil: Date | null;
    /** Süre sonrası kesinti yüzdesi. */
    penaltyPercent: number;
  };
  /** Konaklamanın tamamı için tutarlar (kuruş). */
  price: { currency: string; baseMinor: number; taxesMinor: number; feesMinor: number };
  roomsLeft: number | null;
  pricedAt: Date;
  validUntil: Date;
}

export type RawOffer = RawFlightOffer | RawRoomOffer;

export type RepriceOutcome = { kind: 'available'; offer: RawOffer } | { kind: 'sold_out' };

export interface HoldResult {
  holdId: string;
  expiresAt: Date;
}

export interface Traveller {
  type: PaxType;
  givenName: string;
  familyName: string;
  /** YYYY-MM-DD */
  birthDate: string;
}

export interface BookRequest {
  providerOfferRef: string;
  holdId?: string;
  travellers: Traveller[];
  /** Sağlayıcıya özgü idempotency anahtarı: aynı anahtarla tekrar çağrı aynı sonucu döner. */
  idempotencyKey: string;
}

export type ProviderBookingStatus = 'CONFIRMED' | 'PENDING' | 'FAILED' | 'CANCELLED';

export interface ProviderBooking {
  /** PNR / voucher. CONFIRMED yalnız bu doluyken geçerlidir. */
  providerReference: string | null;
  status: ProviderBookingStatus;
  totalMinor: number;
  currency: string;
  createdAt: Date;
}

export interface CancelResult {
  status: 'CANCELLED' | 'REJECTED';
  refundableMinor: number;
  currency: string;
}

export interface OfferRules {
  refundability: Refundability;
  /** Türkçe kural özetleri (mock metin). */
  lines: string[];
}

export interface ProviderHealth {
  status: 'up' | 'degraded' | 'down';
  latencyMs: number;
}

export interface ProviderAdapter {
  readonly id: string;
  readonly name: string;
  readonly type: ProviderType;
  readonly isMock: boolean;
  readonly capabilities: ReadonlySet<Capability>;

  searchFlights(q: FlightSearchQuery, ctx?: CallContext): Promise<AdapterResult<RawFlightOffer[]>>;
  searchHotels(q: HotelSearchQuery, ctx?: CallContext): Promise<AdapterResult<RawRoomOffer[]>>;
  reprice(providerOfferRef: string, ctx?: CallContext): Promise<AdapterResult<RepriceOutcome>>;
  hold(providerOfferRef: string, ctx?: CallContext): Promise<AdapterResult<HoldResult>>;
  book(req: BookRequest, ctx?: CallContext): Promise<AdapterResult<ProviderBooking>>;
  getBooking(providerReference: string, ctx?: CallContext): Promise<AdapterResult<ProviderBooking>>;
  cancel(
    providerReference: string,
    idempotencyKey: string,
    ctx?: CallContext,
  ): Promise<AdapterResult<CancelResult>>;
  getRules(providerOfferRef: string, ctx?: CallContext): Promise<AdapterResult<OfferRules>>;
  health(ctx?: CallContext): Promise<AdapterResult<ProviderHealth>>;
}

/**
 * Varsayılan olarak her yeteneği `unsupported` döndüren taban sınıf. Adapter yalnız desteklediği
 * yetenekleri ezer; `capabilities` kümesi ezilen yöntemlerle tutarlı olmalıdır.
 */
export abstract class BaseAdapter implements ProviderAdapter {
  abstract readonly id: string;
  abstract readonly name: string;
  abstract readonly type: ProviderType;
  abstract readonly isMock: boolean;
  abstract readonly capabilities: ReadonlySet<Capability>;

  protected unsupported<T>(capability: Capability): Promise<AdapterResult<T>> {
    return Promise.resolve(
      unsupported<T>(capability, `${this.id} bu yeteneği desteklemiyor: ${capability}`),
    );
  }

  searchFlights(
    _q: FlightSearchQuery,
    _ctx?: CallContext,
  ): Promise<AdapterResult<RawFlightOffer[]>> {
    return this.unsupported('searchFlights');
  }
  searchHotels(_q: HotelSearchQuery, _ctx?: CallContext): Promise<AdapterResult<RawRoomOffer[]>> {
    return this.unsupported('searchHotels');
  }
  reprice(_ref: string, _ctx?: CallContext): Promise<AdapterResult<RepriceOutcome>> {
    return this.unsupported('reprice');
  }
  hold(_ref: string, _ctx?: CallContext): Promise<AdapterResult<HoldResult>> {
    return this.unsupported('hold');
  }
  book(_req: BookRequest, _ctx?: CallContext): Promise<AdapterResult<ProviderBooking>> {
    return this.unsupported('book');
  }
  getBooking(_ref: string, _ctx?: CallContext): Promise<AdapterResult<ProviderBooking>> {
    return this.unsupported('getBooking');
  }
  cancel(_ref: string, _key: string, _ctx?: CallContext): Promise<AdapterResult<CancelResult>> {
    return this.unsupported('cancel');
  }
  getRules(_ref: string, _ctx?: CallContext): Promise<AdapterResult<OfferRules>> {
    return this.unsupported('getRules');
  }
  health(_ctx?: CallContext): Promise<AdapterResult<ProviderHealth>> {
    return this.unsupported('health');
  }
}
