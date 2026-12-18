import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { ProblemException } from '../../common/problem';
import { CATALOG_STORE, CatalogStore } from '../catalog/catalog.store';
import { DealService } from '../deal-scoring/deal.service';
import type {
  CanonicalFlightOffer,
  CanonicalOffer,
  CanonicalRoomOffer,
} from '../normalization/canonical.types';
import { isStale } from '../normalization/matching';
import { NormalizationError, normalizeFlight, normalizeRoom } from '../normalization/normalize';
import type { OfferRules } from '../provider-adapters/adapter.types';
import { FARE_BRANDS, hotelById } from '../provider-adapters/mock/reference-data';
import { rulesText } from '../provider-adapters/mock/mock-flight.adapter';
import { PROVIDER_REGISTRY, ProviderRegistry } from '../provider-adapters/provider-registry';
import { BOARD_LABELS, flightView, hotelView, roomView } from './presenters';
import { providerProblem } from './provider-problem';
import { SEARCH_CONFIG, SearchConfig } from './search.config';
import { SearchService } from './search.service';
import { offerIdSchema } from './search.schemas';

/** Teklif detayı ve yeniden fiyatlama (reprice). Aşama 4 rezervasyon akışı reprice'ı buradan alır. */
@Injectable()
export class OffersService {
  constructor(
    @Inject(PROVIDER_REGISTRY) private readonly registry: ProviderRegistry,
    @Inject(CATALOG_STORE) private readonly store: CatalogStore,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(SEARCH_CONFIG) private readonly config: SearchConfig,
    private readonly deals: DealService,
    private readonly search: SearchService,
  ) {}

  async load(offerId: string): Promise<CanonicalOffer> {
    if (!offerIdSchema.safeParse(offerId).success) throw notFound();
    const offer = await this.store.findOffer(offerId);
    if (!offer) throw notFound();
    return offer;
  }

  async detail(offerId: string) {
    const offer = await this.load(offerId);
    const now = this.clock.now();
    const evaluations = await this.deals.evaluate([offer]);
    const rules = await this.rules(offer);
    const stale = isStale(offer, now, this.config.offerMaxAgeMs);
    return this.present(offer, evaluations.get(offer.id), { stale, rules });
  }

  async reprice(offerId: string) {
    const offer = await this.load(offerId);
    const adapter = this.registry.get(offer.providerId);
    if (!adapter) throw notFound();
    let result;
    try {
      result = await adapter.reprice(offer.providerOfferRef);
    } catch (err) {
      throw providerProblem(err);
    }
    if (result.kind === 'unsupported') {
      throw new ProblemException(
        409,
        'REPRICE_UNSUPPORTED',
        'Bu sağlayıcı yeniden fiyatlamayı desteklemiyor',
      );
    }
    const now = this.clock.now();
    const previous = { amountMinor: offer.display.totalMinor, currency: 'TRY' };
    if (result.value.kind === 'sold_out') {
      const soldOut = { ...offer, inventory: 0, lastVerifiedAt: now } as CanonicalOffer;
      await this.store.saveOffers([soldOut]);
      await this.search.recordObservations([soldOut], false);
      await this.store.removeDeal(offer.id);
      return {
        status: 'SOLD_OUT' as const,
        offerId: offer.id,
        verifiedAt: now.toISOString(),
        previousPrice: previous,
        currentPrice: null,
        difference: null,
        offer: null,
      };
    }
    const raw = result.value.offer;
    const info = { id: adapter.id, name: adapter.name, isMock: adapter.isMock };
    let fresh: CanonicalOffer;
    try {
      fresh = raw.productType === 'FLIGHT' ? normalizeFlight(raw, info) : normalizeRoom(raw, info);
    } catch (err) {
      if (err instanceof NormalizationError || err instanceof RangeError) {
        throw new ProblemException(502, 'PROVIDER_UNAVAILABLE', 'Sağlayıcı geçersiz yanıt verdi');
      }
      throw err;
    }
    if (fresh.canonicalKey !== offer.canonicalKey) {
      // Koşullar değiştiyse bu artık aynı teklif değildir; sessizce birleştirilmez.
      throw new ProblemException(
        409,
        'OFFER_CONDITIONS_CHANGED',
        'Teklifin koşulları değişti',
        'Lütfen yeniden arama yapın.',
      );
    }
    // Kanonik kimlik sabit kalır (sağlayıcı referansı yenilenmiş olabilir).
    fresh = { ...fresh, id: offer.id, lastVerifiedAt: now } as CanonicalOffer;
    const changed =
      fresh.price.totalMinor !== offer.price.totalMinor ||
      fresh.price.currency !== offer.price.currency;
    await this.store.saveOffers([fresh]);
    const evaluations = await this.deals.evaluate([fresh]);
    await this.deals.persist([fresh], evaluations);
    await this.search.recordObservations([fresh]);
    const current = { amountMinor: fresh.display.totalMinor, currency: 'TRY' };
    return {
      status: changed ? ('PRICE_CHANGED' as const) : ('CONFIRMED' as const),
      offerId: offer.id,
      verifiedAt: now.toISOString(),
      previousPrice: previous,
      currentPrice: current,
      difference: { amountMinor: current.amountMinor - previous.amountMinor, currency: 'TRY' },
      offer: this.present(fresh, evaluations.get(fresh.id), { stale: false, rules: null }),
    };
  }

  private present(
    offer: CanonicalOffer,
    ev: Parameters<typeof flightView>[1],
    extra: { stale: boolean; rules: { source: 'PROVIDER' | 'CANONICAL'; lines: string[] } | null },
  ) {
    if (offer.productType === 'FLIGHT') {
      return {
        productType: 'FLIGHT' as const,
        stale: extra.stale,
        rules: extra.rules,
        offer: flightView(offer, ev),
      };
    }
    const hotel = hotelById(offer.hotelId);
    return {
      productType: 'HOTEL' as const,
      stale: extra.stale,
      rules: extra.rules,
      hotel: hotel ? hotelView(hotel) : null,
      offer: roomView(offer, ev),
    };
  }

  /** Kurallar: sağlayıcıdan; desteklenmiyor veya erişilemiyorsa kanonik veriden türetilir. */
  private async rules(
    offer: CanonicalOffer,
  ): Promise<{ source: 'PROVIDER' | 'CANONICAL'; lines: string[] }> {
    const adapter = this.registry.get(offer.providerId);
    if (adapter) {
      try {
        const r = await adapter.getRules(offer.providerOfferRef);
        if (r.kind === 'ok') return { source: 'PROVIDER', lines: (r.value as OfferRules).lines };
      } catch {
        // kanonik veriye düş
      }
    }
    return { source: 'CANONICAL', lines: canonicalRules(offer) };
  }
}

function notFound(): ProblemException {
  return new ProblemException(
    404,
    'OFFER_NOT_FOUND',
    'Teklif bulunamadı',
    'Teklif süresi dolmuş veya hiç var olmamış olabilir; lütfen yeniden arama yapın.',
  );
}

export function canonicalRules(o: CanonicalOffer): string[] {
  if (o.productType === 'FLIGHT') return flightRules(o);
  return roomRules(o);
}

function flightRules(o: CanonicalFlightOffer): string[] {
  const brand = o.fareBrandCode.split('-')[1] as keyof typeof FARE_BRANDS;
  const def = FARE_BRANDS[brand];
  if (def) return rulesText(def, o.baggage.checked === null && def.checked !== null);
  return [`Tarife: ${o.fareFamily}`];
}

function roomRules(o: CanonicalRoomOffer): string[] {
  const lines = [`Pansiyon: ${BOARD_LABELS[o.board]}.`];
  lines.push(
    o.cancellation.freeCancellationUntil
      ? `Ücretsiz iptal son anı: ${o.cancellation.freeCancellationUntil.toISOString()} (UTC).`
      : 'İade edilemez fiyat.',
  );
  return lines;
}
