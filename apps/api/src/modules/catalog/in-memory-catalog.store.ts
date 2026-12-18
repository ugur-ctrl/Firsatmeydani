import type { Observation } from '../deal-scoring/deal-scoring';
import type { CanonicalOffer } from '../normalization/canonical.types';
import type {
  CatalogStore,
  DealQuery,
  DealRecord,
  ObservationInput,
  ProviderRecord,
} from './catalog.store';

function clone<T>(v: T): T {
  return structuredClone(v);
}

/** Bellek içi katalog deposu (testler ve DB'siz yerel deneme). */
export class InMemoryCatalogStore implements CatalogStore {
  readonly providers = new Map<string, ProviderRecord>();
  readonly offers = new Map<string, CanonicalOffer>();
  readonly observations: ObservationInput[] = [];
  readonly deals = new Map<string, DealRecord>();

  async syncReferenceData(providers: ProviderRecord[]): Promise<void> {
    for (const p of providers) this.providers.set(p.id, p);
  }

  async saveOffers(offers: CanonicalOffer[]): Promise<void> {
    for (const o of offers) this.offers.set(o.id, clone(o));
  }

  async findOffer(id: string): Promise<CanonicalOffer | null> {
    const o = this.offers.get(id);
    return o ? clone(o) : null;
  }

  async recordObservations(obs: ObservationInput[]): Promise<void> {
    this.observations.push(...obs.map(clone));
  }

  async findObservations(keys: string[], since: Date): Promise<Map<string, Observation[]>> {
    const set = new Set(keys);
    const out = new Map<string, Observation[]>();
    for (const o of this.observations) {
      if (!set.has(o.comparableKey) || o.observedAt < since) continue;
      const list = out.get(o.comparableKey) ?? [];
      list.push({
        priceMinor: o.priceMinor,
        currency: o.currency,
        observedAt: o.observedAt,
        available: o.available,
      });
      out.set(o.comparableKey, list);
    }
    return out;
  }

  async upsertDeal(deal: DealRecord): Promise<void> {
    this.deals.set(deal.offerId, clone(deal));
  }

  async removeDeal(offerId: string): Promise<void> {
    this.deals.delete(offerId);
  }

  async listDeals(q: DealQuery): Promise<DealRecord[]> {
    return [...this.deals.values()]
      .filter(
        (d) =>
          d.expiresAt > q.now &&
          d.verifiedAt >= q.verifiedSince &&
          (!q.productType || d.productType === q.productType) &&
          (!q.origin || d.summary.origin === q.origin) &&
          (!q.regionCode || d.summary.regionCode === q.regionCode),
      )
      .sort((a, b) => b.score - a.score || b.discountBps - a.discountBps)
      .slice(0, q.limit)
      .map(clone);
  }
}
