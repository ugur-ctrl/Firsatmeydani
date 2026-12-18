import { Inject, Injectable, Logger } from '@nestjs/common';
import { SpanStatusCode, trace } from '@opentelemetry/api';
import { CLOCK, Clock } from '../../common/clock';
import { MOCK_NOTICE } from '../../common/mock-notice';
import { ProblemException } from '../../common/problem';
import { CATALOG_STORE, CatalogStore, ObservationInput } from '../catalog/catalog.store';
import { DealService } from '../deal-scoring/deal.service';
import type { CanonicalOffer, CanonicalRoomOffer } from '../normalization/canonical.types';
import { MOCK_FX_TABLE } from '../normalization/fx';
import {
  compareByPrice,
  groupOffers,
  isStale,
  OfferGroup,
  sortFlightGroups,
} from '../normalization/matching';
import {
  NormalizationError,
  normalizeFlight,
  normalizeRoom,
  ProviderInfo,
} from '../normalization/normalize';
import type { AdapterResult, ProviderType } from '../provider-adapters/adapter.types';
import { hotelById } from '../provider-adapters/mock/reference-data';
import { ProviderError } from '../provider-adapters/provider-error';
import { PROVIDER_REGISTRY, ProviderRegistry } from '../provider-adapters/provider-registry';
import type { ResilientAdapter } from '../provider-adapters/resilience/resilient-adapter';
import { flightGroupView, hotelView, roomView } from './presenters';
import { SEARCH_CONFIG, SearchConfig } from './search.config';
import type { FlightSearchRequest, HotelSearchRequest } from './search.schemas';

export type ProviderCallStatus =
  'OK' | 'UNSUPPORTED' | 'TIMEOUT' | 'CIRCUIT_OPEN' | 'RATE_LIMITED' | 'ERROR';

export interface ProviderStatusView {
  providerId: string;
  name: string;
  mock: boolean;
  status: ProviderCallStatus;
  offerCount: number;
  durationMs: number;
  errorCode: string | null;
}

const tracer = trace.getTracer('firsatmeydani.search');

/** Search modülü: doğrulanmış isteği sağlayıcılara dağıtır, normalleştirir, eşleştirir, sıralar. */
@Injectable()
export class SearchService {
  private readonly log = new Logger('SearchService');
  private readonly lastObservation = new Map<string, { at: number; price: number }>();

  constructor(
    @Inject(PROVIDER_REGISTRY) private readonly registry: ProviderRegistry,
    @Inject(CATALOG_STORE) private readonly store: CatalogStore,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(SEARCH_CONFIG) private readonly config: SearchConfig,
    private readonly deals: DealService,
  ) {}

  async searchFlights(req: FlightSearchRequest) {
    return tracer.startActiveSpan('search.flights', async (span) => {
      try {
        span.setAttributes({
          'search.origin': req.origin,
          'search.destination': req.destination,
          'search.date': req.departureDate,
        });
        const searchedAt = this.clock.now();
        const query = {
          origin: req.origin,
          destination: req.destination,
          departureDate: req.departureDate,
          cabin: req.cabin,
          passengers: req.passengers,
        };
        const { offers, statuses, invalid } = await this.fanOut(
          'FLIGHT',
          (a) => a.searchFlights(query),
          (raw, p) => {
            const o = normalizeFlight(raw, p);
            const px = o.passengers;
            if (
              px.adults !== req.passengers.adults ||
              px.children !== req.passengers.children ||
              px.infants !== req.passengers.infants
            ) {
              throw new NormalizationError('yolcu bileşimi istekle uyuşmuyor');
            }
            return o;
          },
        );
        const { fresh, hidden } = this.splitStale(offers, searchedAt);
        await this.safe('teklifler kaydedilemedi', () => this.store.saveOffers(fresh));
        const groups = sortFlightGroups(groupOffers(fresh), req.sort);
        const page = groups.slice(0, req.limit);
        const evaluations = await this.deals.evaluate(page.map((g) => g.best));
        await this.deals.persist(
          page.map((g) => g.best),
          evaluations,
        );
        await this.recordObservations(fresh);
        span.setAttribute('search.results', page.length);
        return {
          meta: this.meta(searchedAt, statuses, groups.length, page.length, hidden, invalid),
          results: page.map((g) => flightGroupView(g, evaluations.get(g.best.id))),
        };
      } catch (err) {
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw err;
      } finally {
        span.end();
      }
    });
  }

  async searchHotels(req: HotelSearchRequest) {
    return tracer.startActiveSpan('search.hotels', async (span) => {
      try {
        span.setAttributes({ 'search.region': req.regionCode, 'search.checkIn': req.checkIn });
        const searchedAt = this.clock.now();
        const query = {
          regionCode: req.regionCode,
          checkIn: req.checkIn,
          checkOut: req.checkOut,
          occupancy: req.occupancy,
        };
        const { offers, statuses, invalid } = await this.fanOut(
          'HOTEL',
          (a) => a.searchHotels(query),
          (raw, p) => normalizeRoom(raw, p),
        );
        const { fresh, hidden } = this.splitStale(offers, searchedAt);
        await this.safe('teklifler kaydedilemedi', () => this.store.saveOffers(fresh));
        const groups = groupOffers(fresh);
        const byHotel = new Map<string, OfferGroup<CanonicalRoomOffer>[]>();
        for (const g of groups) {
          const list = byHotel.get(g.best.hotelId) ?? [];
          list.push(g);
          byHotel.set(g.best.hotelId, list);
        }
        const hotels = [...byHotel.entries()].map(([hotelId, gs]) => {
          const sorted = [...gs].sort((a, b) => compareByPrice(a.best, b.best));
          return {
            hotel: hotelById(hotelId)!,
            groups: sorted,
            cheapest: sorted[0].best.display.totalMinor,
          };
        });
        hotels.sort((a, b) =>
          req.sort === 'STARS'
            ? b.hotel.stars - a.hotel.stars || a.cheapest - b.cheapest
            : a.cheapest - b.cheapest || b.hotel.stars - a.hotel.stars,
        );
        const page = hotels.slice(0, req.limit);
        const bests = page.flatMap((h) => h.groups.map((g) => g.best));
        const evaluations = await this.deals.evaluate(bests);
        await this.deals.persist(bests, evaluations);
        await this.recordObservations(fresh);
        return {
          meta: this.meta(searchedAt, statuses, hotels.length, page.length, hidden, invalid),
          hotels: page.map((h) => ({
            hotel: hotelView(h.hotel),
            cheapestTotal: { amountMinor: h.cheapest, currency: 'TRY' },
            offers: h.groups.map((g) =>
              roomView(g.best, evaluations.get(g.best.id), g.alternatives),
            ),
          })),
        };
      } finally {
        span.end();
      }
    });
  }

  private async fanOut<R, O extends CanonicalOffer>(
    type: ProviderType,
    call: (a: ResilientAdapter) => Promise<AdapterResult<R[]>>,
    normalize: (raw: R, p: ProviderInfo) => O,
  ): Promise<{ offers: O[]; statuses: ProviderStatusView[]; invalid: number }> {
    const adapters = this.registry.ofType(type);
    let invalid = 0;
    const settled = await Promise.all(
      adapters.map(async (a) => {
        const started = Date.now();
        const status: ProviderStatusView = {
          providerId: a.id,
          name: a.name,
          mock: a.isMock,
          status: 'OK',
          offerCount: 0,
          durationMs: 0,
          errorCode: null,
        };
        const offers: O[] = [];
        try {
          const res = await call(a);
          if (res.kind === 'unsupported') {
            status.status = 'UNSUPPORTED';
          } else {
            const info = { id: a.id, name: a.name, isMock: a.isMock };
            for (const raw of res.value) {
              try {
                offers.push(normalize(raw, info));
              } catch (err) {
                invalid++;
                this.log.warn(`${a.id}: geçersiz teklif atlandı (${(err as Error).message})`);
              }
            }
            status.offerCount = offers.length;
          }
        } catch (err) {
          const code = err instanceof ProviderError ? err.code : 'UNAVAILABLE';
          status.errorCode = code;
          status.status =
            code === 'TIMEOUT' || code === 'ABORTED'
              ? 'TIMEOUT'
              : code === 'CIRCUIT_OPEN'
                ? 'CIRCUIT_OPEN'
                : code === 'RATE_LIMITED'
                  ? 'RATE_LIMITED'
                  : 'ERROR';
        }
        status.durationMs = Date.now() - started;
        return { status, offers };
      }),
    );
    const statuses = settled.map((s) => s.status);
    const answered = statuses.filter((s) => s.status === 'OK' || s.status === 'UNSUPPORTED');
    if (adapters.length && !answered.length) {
      throw new ProblemException(
        503,
        'ALL_PROVIDERS_FAILED',
        'Sağlayıcılara ulaşılamadı',
        'Arama şu anda tamamlanamadı; lütfen biraz sonra tekrar deneyin.',
        { providers: statuses },
      );
    }
    return { offers: settled.flatMap((s) => s.offers), statuses, invalid };
  }

  private splitStale<O extends CanonicalOffer>(
    offers: O[],
    now: Date,
  ): { fresh: O[]; hidden: number } {
    const fresh = offers.filter((o) => !isStale(o, now, this.config.offerMaxAgeMs));
    return { fresh, hidden: offers.length - fresh.length };
  }

  /** Arama sonuçlarından fiyat gözlemi kaydı (yalnız taze, doğrulanmış fiyatlar). */
  async recordObservations(offers: CanonicalOffer[], available = true): Promise<void> {
    const now = this.clock.now().getTime();
    const rows: ObservationInput[] = [];
    for (const o of offers) {
      const k = `${o.comparableKey}|${o.providerId}|${o.price.currency}`;
      const prev = this.lastObservation.get(k);
      if (
        available &&
        prev &&
        prev.price === o.unitPriceMinor &&
        now - prev.at < this.config.observationDedupMs
      ) {
        continue;
      }
      this.lastObservation.set(k, { at: now, price: o.unitPriceMinor });
      rows.push({
        productType: o.productType,
        canonicalKey: o.canonicalKey,
        comparableKey: o.comparableKey,
        providerId: o.providerId,
        priceMinor: o.unitPriceMinor,
        currency: o.price.currency,
        observedAt: o.lastVerifiedAt,
        available,
        offerId: o.id,
      });
    }
    if (this.lastObservation.size > 50_000) this.lastObservation.clear();
    await this.safe('fiyat gözlemleri kaydedilemedi', () => this.store.recordObservations(rows));
  }

  private meta(
    searchedAt: Date,
    providers: ProviderStatusView[],
    total: number,
    returned: number,
    hiddenStale: number,
    invalid: number,
  ) {
    return {
      searchedAt: searchedAt.toISOString(),
      mock: true,
      notice: MOCK_NOTICE,
      displayCurrency: 'TRY',
      totalResults: total,
      returnedResults: returned,
      hiddenStaleCount: hiddenStale,
      invalidOfferCount: invalid,
      offerMaxAgeSeconds: Math.round(this.config.offerMaxAgeMs / 1000),
      fx: {
        source: MOCK_FX_TABLE.source,
        asOf: MOCK_FX_TABLE.asOf,
        ratesToTry: { ...MOCK_FX_TABLE.rates },
      },
      providers,
    };
  }

  private async safe(what: string, fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (err) {
      this.log.error(`${what}: ${(err as Error).message}`);
    }
  }
}
