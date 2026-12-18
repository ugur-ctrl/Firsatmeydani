import { Controller, Get, Inject, Query } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { CATALOG_STORE, CatalogStore } from '../catalog/catalog.store';
import { toTry } from '../normalization/fx';
import { MOCK_NOTICE } from '../../common/mock-notice';
import { dealsQuerySchema } from '../search/search.schemas';
import { DEAL_PARAMS } from './deal-scoring';
import type { z } from 'zod';

/** Fırsat vitrini: yalnız son 15 dk içinde teyit edilmiş, süresi dolmamış doğrulanmış fırsatlar. */
@Controller('deals')
export class DealsController {
  constructor(
    @Inject(CATALOG_STORE) private readonly store: CatalogStore,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async list(@Query(new ZodValidationPipe(dealsQuerySchema)) q: z.infer<typeof dealsQuerySchema>) {
    const now = this.clock.now();
    const deals = await this.store.listDeals({
      productType: q.type,
      origin: q.origin,
      regionCode: q.region,
      now,
      verifiedSince: new Date(now.getTime() - DEAL_PARAMS.verifyWindowMs),
      limit: q.limit,
    });
    return {
      meta: {
        generatedAt: now.toISOString(),
        mock: true,
        notice: MOCK_NOTICE,
        verifyWindowMinutes: DEAL_PARAMS.verifyWindowMs / 60_000,
        count: deals.length,
      },
      deals: deals.map((d) => ({
        dealId: d.id,
        offerId: d.offerId,
        productType: d.productType,
        verifiedDeal: true,
        label: 'Doğrulanmış fırsat',
        summary: d.summary,
        price: d.summary.displayPrice,
        unitPrice: { amountMinor: d.currentPriceMinor, currency: d.currency },
        reference: {
          price: { amountMinor: d.referencePriceMinor, currency: d.currency },
          displayPrice: { amountMinor: toTry(d.referencePriceMinor, d.currency), currency: 'TRY' },
          unit: String(d.evidence.unit ?? 'UNIT'),
          method: 'MEDIAN_30D',
          source: 'INTERNAL_PRICE_OBSERVATIONS',
          observationCount: Number(d.evidence.observationCount),
          distinctDays: Number(d.evidence.distinctDays),
          windowStart: String(d.evidence.windowStart),
          windowEnd: String(d.evidence.windowEnd),
          lastObservedAt: String(d.evidence.lastObservedAt),
        },
        discountPercent: d.discountBps / 100,
        score: d.score,
        verifiedAt: d.verifiedAt.toISOString(),
        expiresAt: d.expiresAt.toISOString(),
      })),
    };
  }
}
