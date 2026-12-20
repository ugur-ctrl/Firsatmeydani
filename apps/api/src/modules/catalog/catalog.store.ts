import type { CanonicalOffer } from '../normalization/canonical.types';
import type { Observation } from '../deal-scoring/deal-scoring';
import type { ProviderType } from '../provider-adapters/adapter.types';

export const CATALOG_STORE = Symbol('CATALOG_STORE');

export type ProductType = 'FLIGHT' | 'HOTEL';

export interface ProviderRecord {
  id: string;
  name: string;
  type: ProviderType;
  isMock: boolean;
}

export interface ObservationInput {
  productType: ProductType;
  canonicalKey: string;
  comparableKey: string;
  providerId: string;
  priceMinor: number;
  currency: string;
  observedAt: Date;
  available: boolean;
  offerId: string | null;
}

/** Vitrin için fırsat özeti (sağlayıcı referansı içermez). */
export interface DealSummary {
  productType: ProductType;
  /** Sağlayıcı görünen adı ve test bayrağı (sözleşme 0.4.0; eski kayıtlarda olmayabilir). */
  provider?: { id: string; name: string; mock: boolean };
  title: string;
  origin?: string;
  destination?: string;
  departureAt?: string;
  departureLocal?: string;
  carrierName?: string;
  fareFamily?: string;
  hotelId?: string;
  hotelName?: string;
  city?: string;
  regionCode?: string;
  checkIn?: string;
  checkOut?: string;
  board?: string;
  providerId: string;
  displayPrice: { amountMinor: number; currency: 'TRY' };
}

export interface DealRecord {
  id: string;
  productType: ProductType;
  offerId: string;
  comparableKey: string;
  currentPriceMinor: number;
  referencePriceMinor: number;
  currency: string;
  discountBps: number;
  score: number;
  evidence: Record<string, unknown>;
  summary: DealSummary;
  verifiedAt: Date;
  expiresAt: Date;
}

export interface DealQuery {
  productType?: ProductType;
  origin?: string;
  regionCode?: string;
  now: Date;
  verifiedSince: Date;
  limit: number;
}

/**
 * Kanonik katalog deposu (CanonicalCatalog). Prisma (PostgreSQL) uygulaması üretim/entegrasyon
 * içindir; bellek içi uygulama Docker gerektirmeyen birim/e2e testleri içindir.
 */
export interface CatalogStore {
  syncReferenceData(providers: ProviderRecord[]): Promise<void>;
  saveOffers(offers: CanonicalOffer[]): Promise<void>;
  findOffer(id: string): Promise<CanonicalOffer | null>;
  recordObservations(obs: ObservationInput[]): Promise<void>;
  /** comparableKey → `since` sonrası gözlemler. */
  findObservations(comparableKeys: string[], since: Date): Promise<Map<string, Observation[]>>;
  upsertDeal(deal: DealRecord): Promise<void>;
  removeDeal(offerId: string): Promise<void>;
  listDeals(q: DealQuery): Promise<DealRecord[]>;
}
