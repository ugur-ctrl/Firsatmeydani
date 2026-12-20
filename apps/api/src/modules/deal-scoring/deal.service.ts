import { Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { shortHash } from '../../common/hash';
import { toLocalIso } from '../../common/time';
import { CATALOG_STORE, CatalogStore, DealRecord, DealSummary } from '../catalog/catalog.store';
import type { CanonicalOffer } from '../normalization/canonical.types';
import { AIRPORTS, hotelById } from '../provider-adapters/mock/reference-data';
import { DEAL_PARAMS, DealEvaluation, evaluateDeal, Observation } from './deal-scoring';

/** DealScoring modülü: gözlemlerden referans çıkarır, puanlar, doğrulanmış fırsatları saklar. */
@Injectable()
export class DealService {
  private readonly log = new Logger('DealService');

  constructor(
    @Inject(CATALOG_STORE) private readonly store: CatalogStore,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Teklifler için fırsat değerlendirmesi (tek sorguda gözlemler). Depo hatasında "güncel teklif". */
  async evaluate(offers: CanonicalOffer[]): Promise<Map<string, DealEvaluation>> {
    const now = this.clock.now();
    const since = new Date(now.getTime() - DEAL_PARAMS.windowDays * 86_400_000);
    let byKey = new Map<string, Observation[]>();
    try {
      byKey = await this.store.findObservations(
        offers.map((o) => o.comparableKey),
        since,
      );
    } catch (err) {
      this.log.warn(`Gözlemler okunamadı, referans yok sayılıyor: ${(err as Error).message}`);
    }
    const out = new Map<string, DealEvaluation>();
    for (const o of offers) {
      out.set(
        o.id,
        evaluateDeal({
          currentMinor: o.unitPriceMinor,
          currency: o.price.currency,
          inventory: o.inventory,
          verifiedAt: o.lastVerifiedAt,
          refundability: o.refundability,
          observations: byKey.get(o.comparableKey) ?? [],
          now,
        }),
      );
    }
    return out;
  }

  /** Doğrulanmış fırsatı vitrine yazar; artık fırsat olmayanı kaldırır. Hata aramayı bozmaz. */
  async persist(offers: CanonicalOffer[], evaluations: Map<string, DealEvaluation>): Promise<void> {
    const tasks = offers.map(async (o) => {
      const ev = evaluations.get(o.id);
      if (!ev) return;
      if (ev.verifiedDeal && ev.reference) {
        await this.store.upsertDeal(this.toRecord(o, ev));
      } else {
        await this.store.removeDeal(o.id);
      }
    });
    const results = await Promise.allSettled(tasks);
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed) this.log.warn(`${failed} fırsat kaydı yazılamadı`);
  }

  private toRecord(
    o: CanonicalOffer,
    ev: Extract<DealEvaluation, { discountBps: number }>,
  ): DealRecord {
    const verifyDeadline = new Date(o.lastVerifiedAt.getTime() + DEAL_PARAMS.verifyWindowMs);
    return {
      id: `dl_${shortHash(o.id)}`,
      productType: o.productType,
      offerId: o.id,
      comparableKey: o.comparableKey,
      currentPriceMinor: o.unitPriceMinor,
      referencePriceMinor: ev.reference.priceMinor,
      currency: o.price.currency,
      discountBps: ev.discountBps,
      score: ev.score,
      evidence: {
        ...ev.reference,
        windowStart: ev.reference.windowStart.toISOString(),
        windowEnd: ev.reference.windowEnd.toISOString(),
        firstObservedAt: ev.reference.firstObservedAt.toISOString(),
        lastObservedAt: ev.reference.lastObservedAt.toISOString(),
        unit: o.productType === 'FLIGHT' ? 'ADULT_FARE' : 'NIGHTLY_RATE',
      },
      summary: summarize(o),
      verifiedAt: o.lastVerifiedAt,
      expiresAt: new Date(Math.min(o.expiresAt.getTime(), verifyDeadline.getTime())),
    };
  }
}

export function summarize(o: CanonicalOffer): DealSummary {
  if (o.productType === 'FLIGHT') {
    const from = AIRPORTS[o.origin];
    const to = AIRPORTS[o.destination];
    return {
      productType: 'FLIGHT',
      title: `${from?.city ?? o.origin} → ${to?.city ?? o.destination}`,
      origin: o.origin,
      destination: o.destination,
      departureAt: o.departureAt.toISOString(),
      departureLocal: toLocalIso(o.departureAt, from?.timezone ?? 'Europe/Istanbul'),
      carrierName: o.segments[0].carrierName,
      fareFamily: o.fareFamily,
      providerId: o.providerId,
      provider: { id: o.providerId, name: o.providerName, mock: o.isMock },
      displayPrice: { amountMinor: o.display.totalMinor, currency: 'TRY' },
    };
  }
  const h = hotelById(o.hotelId);
  return {
    productType: 'HOTEL',
    title: h?.name ?? o.hotelId,
    hotelId: o.hotelId,
    hotelName: h?.name,
    city: h?.city,
    regionCode: h?.regionCode,
    checkIn: o.checkIn,
    checkOut: o.checkOut,
    board: o.board,
    providerId: o.providerId,
    provider: { id: o.providerId, name: o.providerName, mock: o.isMock },
    displayPrice: { amountMinor: o.display.totalMinor, currency: 'TRY' },
  };
}
