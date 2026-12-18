import type {
  Allowance,
  BoardType,
  CabinClass,
  PassengerMix,
  PaxType,
  Refundability,
} from '../provider-adapters/adapter.types';
import type { FxInfo } from './fx';

/** Sağlayıcı para birimindeki fiyat kırılımı (kuruş). total = base + taxes + fees. */
export interface PriceParts {
  currency: string;
  baseMinor: number;
  taxesMinor: number;
  feesMinor: number;
  totalMinor: number;
}

/** Görüntüleme fiyatı (TRY). Bileşenler ayrı ayrı çevrilir, toplam bileşenlerin toplamıdır. */
export interface DisplayPrice extends PriceParts {
  currency: 'TRY';
  fx: FxInfo | null;
  perPassenger: { type: PaxType; count: number; unitTotalMinor: number; totalMinor: number }[];
}

export interface CanonicalSegment {
  carrierCode: string;
  carrierName: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureAt: Date;
  arrivalAt: Date;
  departureTimeZone: string;
  arrivalTimeZone: string;
  durationMinutes: number;
}

interface OfferCommon {
  id: string;
  providerId: string;
  providerName: string;
  isMock: boolean;
  /** Sağlayıcı referansı: yalnız sunucu içinde (reprice/hold/book). API'de dışarı verilmez. */
  providerOfferRef: string;
  /** Eşleştirme anahtarı (aynı ürün + aynı koşullar). */
  canonicalKey: string;
  /** Fırsat kıyas anahtarı (aynı koşullu karşılaştırılabilir gözlemler). */
  comparableKey: string;
  refundability: Refundability;
  price: PriceParts;
  display: DisplayPrice;
  /** Kıyas birimi fiyatı, sağlayıcı para biriminde (uçuş: 1 yetişkin; otel: gecelik). */
  unitPriceMinor: number;
  /** Kalan koltuk/oda; bilinmiyorsa null. */
  inventory: number | null;
  source: string;
  lastVerifiedAt: Date;
  expiresAt: Date;
}

export interface CanonicalFlightOffer extends OfferCommon {
  productType: 'FLIGHT';
  origin: string;
  destination: string;
  departureAt: Date;
  arrivalAt: Date;
  durationMinutes: number;
  stops: number;
  segments: CanonicalSegment[];
  cabin: CabinClass;
  fareFamily: string;
  fareBrandCode: string;
  baggage: { checked: Allowance | null; cabin: Allowance };
  refundRules: {
    refundPenaltyPercent: number | null;
    changeable: boolean;
    changePenaltyPercent: number | null;
  };
  passengers: PassengerMix;
  /** Kişi başı birim toplamlar, sağlayıcı para biriminde. */
  perPaxProvider: { type: PaxType; count: number; unitTotalMinor: number }[];
}

export interface CanonicalRoomOffer extends OfferCommon {
  productType: 'HOTEL';
  hotelId: string;
  roomTypeCode: string;
  roomName: string;
  board: BoardType;
  checkIn: string;
  checkOut: string;
  nights: number;
  occupancy: { adults: number; childAges: number[] };
  cancellation: { freeCancellationUntil: Date | null; penaltyPercent: number };
}

export type CanonicalOffer = CanonicalFlightOffer | CanonicalRoomOffer;
