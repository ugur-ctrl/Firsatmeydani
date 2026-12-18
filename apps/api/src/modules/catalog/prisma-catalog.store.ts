import { Logger } from '@nestjs/common';
import { localDate, TR_TZ } from '../../common/time';
import type { Observation } from '../deal-scoring/deal-scoring';
import type {
  CanonicalFlightOffer,
  CanonicalOffer,
  CanonicalRoomOffer,
  CanonicalSegment,
} from '../normalization/canonical.types';
import { DISPLAY_CURRENCY, MOCK_FX_TABLE } from '../normalization/fx';
import { rebuildDisplay } from '../normalization/normalize';
import type { PaxType } from '../provider-adapters/adapter.types';
import { HOTELS } from '../provider-adapters/mock/reference-data';
import type { Prisma } from '../../generated/prisma/client';
import type { PrismaService } from './prisma.service';
import type {
  CatalogStore,
  DealQuery,
  DealRecord,
  DealSummary,
  ObservationInput,
  ProviderRecord,
} from './catalog.store';

type Json = Prisma.InputJsonValue;

interface StoredPassengers {
  adults: number;
  children: number;
  infants: number;
  perPax: { type: PaxType; count: number; unitTotalMinor: number }[];
}

type StoredSegment = Omit<CanonicalSegment, 'departureAt' | 'arrivalAt'> & {
  departureAt: string;
  arrivalAt: string;
};

const dateOnly = (d: string): Date => new Date(`${d}T00:00:00.000Z`);
const isoDate = (d: Date): string => d.toISOString().slice(0, 10);

/** PostgreSQL (Prisma) katalog deposu. */
export class PrismaCatalogStore implements CatalogStore {
  private readonly log = new Logger('PrismaCatalogStore');
  private referenceSynced: Promise<void> | null = null;
  private providers: ProviderRecord[] = [];

  constructor(private readonly db: PrismaService) {}

  /** Sağlayıcı ve (mock) tesis kataloğunu FK bütünlüğü için veritabanına yansıtır. */
  syncReferenceData(providers: ProviderRecord[]): Promise<void> {
    this.providers = providers;
    this.referenceSynced = this.doSync().catch((err: unknown) => {
      this.referenceSynced = null;
      throw err;
    });
    return this.referenceSynced;
  }

  private async ensureReference(): Promise<void> {
    if (!this.referenceSynced) await this.syncReferenceData(this.providers);
    else await this.referenceSynced;
  }

  private async doSync(): Promise<void> {
    await this.db.$transaction([
      ...this.providers.map((p) =>
        this.db.provider.upsert({
          where: { id: p.id },
          create: { id: p.id, name: p.name, type: p.type, isMock: p.isMock },
          update: { name: p.name, type: p.type, isMock: p.isMock },
        }),
      ),
      ...HOTELS.map((h) => {
        const data = {
          name: h.name,
          city: h.city,
          regionCode: h.regionCode,
          countryCode: 'TR',
          latitude: h.lat.toFixed(6),
          longitude: h.lon.toFixed(6),
          stars: h.stars,
          amenities: h.amenities,
          isMock: true,
        };
        return this.db.hotel.upsert({
          where: { id: h.id },
          create: { id: h.id, ...data },
          update: data,
        });
      }),
    ]);
    this.log.log(
      `Referans veri eşitlendi: ${this.providers.length} sağlayıcı, ${HOTELS.length} tesis (mock)`,
    );
  }

  async saveOffers(offers: CanonicalOffer[]): Promise<void> {
    if (!offers.length) return;
    await this.ensureReference();
    const ops = offers.map((o) =>
      o.productType === 'FLIGHT' ? this.upsertFlight(o) : this.upsertRoom(o),
    );
    await this.db.$transaction(ops);
  }

  private upsertFlight(o: CanonicalFlightOffer) {
    const passengers: StoredPassengers = {
      ...o.passengers,
      perPax: o.perPaxProvider,
    };
    const segments: StoredSegment[] = o.segments.map((s) => ({
      ...s,
      departureAt: s.departureAt.toISOString(),
      arrivalAt: s.arrivalAt.toISOString(),
    }));
    const data = {
      canonicalKey: o.canonicalKey,
      comparableKey: o.comparableKey,
      origin: o.origin,
      destination: o.destination,
      departureAt: o.departureAt,
      arrivalAt: o.arrivalAt,
      segments: segments as unknown as Json,
      cabin: o.cabin,
      fareFamily: o.fareFamily,
      baggage: { ...o.baggage, fareBrandCode: o.fareBrandCode } as unknown as Json,
      refundability: o.refundability,
      refundRules: o.refundRules as unknown as Json,
      passengers: passengers as unknown as Json,
      baseMinor: o.price.baseMinor,
      taxesMinor: o.price.taxesMinor,
      feesMinor: o.price.feesMinor,
      totalMinor: o.price.totalMinor,
      currency: o.price.currency,
      displayTotalMinor: o.display.totalMinor,
      displayCurrency: DISPLAY_CURRENCY,
      fxRate: o.price.currency === 'TRY' ? null : MOCK_FX_TABLE.rates[o.price.currency],
      adultUnitMinor: o.unitPriceMinor,
      seatsLeft: o.inventory,
      source: o.source,
      lastVerifiedAt: o.lastVerifiedAt,
      expiresAt: o.expiresAt,
    };
    return this.db.flightOffer.upsert({
      where: { id: o.id },
      create: { id: o.id, providerId: o.providerId, providerOfferRef: o.providerOfferRef, ...data },
      update: data,
    });
  }

  private upsertRoom(o: CanonicalRoomOffer) {
    const data = {
      hotelId: o.hotelId,
      canonicalKey: o.canonicalKey,
      comparableKey: o.comparableKey,
      roomType: o.roomTypeCode,
      roomName: o.roomName,
      board: o.board,
      occupancy: o.occupancy as unknown as Json,
      checkIn: dateOnly(o.checkIn),
      checkOut: dateOnly(o.checkOut),
      nights: o.nights,
      refundability: o.refundability,
      cancellationPolicy: {
        freeCancellationUntil: o.cancellation.freeCancellationUntil?.toISOString() ?? null,
        penaltyPercent: o.cancellation.penaltyPercent,
      },
      baseMinor: o.price.baseMinor,
      taxesMinor: o.price.taxesMinor,
      feesMinor: o.price.feesMinor,
      totalMinor: o.price.totalMinor,
      currency: o.price.currency,
      displayTotalMinor: o.display.totalMinor,
      displayCurrency: DISPLAY_CURRENCY,
      fxRate: o.price.currency === 'TRY' ? null : MOCK_FX_TABLE.rates[o.price.currency],
      nightlyMinor: o.unitPriceMinor,
      roomsLeft: o.inventory,
      source: o.source,
      lastVerifiedAt: o.lastVerifiedAt,
      expiresAt: o.expiresAt,
    };
    return this.db.roomOffer.upsert({
      where: { id: o.id },
      create: { id: o.id, providerId: o.providerId, providerOfferRef: o.providerOfferRef, ...data },
      update: data,
    });
  }

  async findOffer(id: string): Promise<CanonicalOffer | null> {
    if (id.startsWith('fo_')) {
      const r = await this.db.flightOffer.findUnique({
        where: { id },
        include: { provider: true },
      });
      if (!r) return null;
      const pax = r.passengers as unknown as StoredPassengers;
      const segs = (r.segments as unknown as StoredSegment[]).map((s) => ({
        ...s,
        departureAt: new Date(s.departureAt),
        arrivalAt: new Date(s.arrivalAt),
      }));
      const bag = r.baggage as unknown as CanonicalFlightOffer['baggage'] & {
        fareBrandCode: string;
      };
      const price = {
        currency: r.currency,
        baseMinor: r.baseMinor,
        taxesMinor: r.taxesMinor,
        feesMinor: r.feesMinor,
        totalMinor: r.totalMinor,
      };
      return {
        id: r.id,
        productType: 'FLIGHT',
        providerId: r.providerId,
        providerName: r.provider.name,
        isMock: r.provider.isMock,
        providerOfferRef: r.providerOfferRef,
        canonicalKey: r.canonicalKey,
        comparableKey: r.comparableKey,
        origin: r.origin,
        destination: r.destination,
        departureAt: r.departureAt,
        arrivalAt: r.arrivalAt,
        durationMinutes: Math.round((r.arrivalAt.getTime() - r.departureAt.getTime()) / 60_000),
        stops: segs.length - 1,
        segments: segs,
        cabin: r.cabin,
        fareFamily: r.fareFamily,
        fareBrandCode: bag.fareBrandCode,
        baggage: { checked: bag.checked, cabin: bag.cabin },
        refundability: r.refundability,
        refundRules: r.refundRules as unknown as CanonicalFlightOffer['refundRules'],
        passengers: { adults: pax.adults, children: pax.children, infants: pax.infants },
        perPaxProvider: pax.perPax,
        price,
        display: rebuildDisplay(price, pax.perPax),
        unitPriceMinor: r.adultUnitMinor,
        inventory: r.seatsLeft,
        source: r.source,
        lastVerifiedAt: r.lastVerifiedAt,
        expiresAt: r.expiresAt,
      };
    }
    if (id.startsWith('ro_')) {
      const r = await this.db.roomOffer.findUnique({ where: { id }, include: { provider: true } });
      if (!r) return null;
      const cp = r.cancellationPolicy as {
        freeCancellationUntil: string | null;
        penaltyPercent: number;
      };
      const price = {
        currency: r.currency,
        baseMinor: r.baseMinor,
        taxesMinor: r.taxesMinor,
        feesMinor: r.feesMinor,
        totalMinor: r.totalMinor,
      };
      return {
        id: r.id,
        productType: 'HOTEL',
        providerId: r.providerId,
        providerName: r.provider.name,
        isMock: r.provider.isMock,
        providerOfferRef: r.providerOfferRef,
        canonicalKey: r.canonicalKey,
        comparableKey: r.comparableKey,
        hotelId: r.hotelId,
        roomTypeCode: r.roomType,
        roomName: r.roomName,
        board: r.board,
        checkIn: isoDate(r.checkIn),
        checkOut: isoDate(r.checkOut),
        nights: r.nights,
        occupancy: r.occupancy as unknown as CanonicalRoomOffer['occupancy'],
        refundability: r.refundability,
        cancellation: {
          freeCancellationUntil: cp.freeCancellationUntil
            ? new Date(cp.freeCancellationUntil)
            : null,
          penaltyPercent: cp.penaltyPercent,
        },
        price,
        display: rebuildDisplay(price, []),
        unitPriceMinor: r.nightlyMinor,
        inventory: r.roomsLeft,
        source: r.source,
        lastVerifiedAt: r.lastVerifiedAt,
        expiresAt: r.expiresAt,
      };
    }
    return null;
  }

  async recordObservations(obs: ObservationInput[]): Promise<void> {
    if (!obs.length) return;
    await this.db.priceObservation.createMany({
      data: obs.map((o) => ({
        productType: o.productType,
        canonicalKey: o.canonicalKey,
        comparableKey: o.comparableKey,
        providerId: o.providerId,
        priceMinor: o.priceMinor,
        currency: o.currency,
        observedAt: o.observedAt,
        observedDay: dateOnly(localDate(o.observedAt, TR_TZ)),
        available: o.available,
        offerId: o.offerId,
      })),
    });
  }

  async findObservations(keys: string[], since: Date): Promise<Map<string, Observation[]>> {
    const out = new Map<string, Observation[]>();
    if (!keys.length) return out;
    const rows = await this.db.priceObservation.findMany({
      where: { comparableKey: { in: [...new Set(keys)] }, observedAt: { gte: since } },
      select: {
        comparableKey: true,
        priceMinor: true,
        currency: true,
        observedAt: true,
        available: true,
      },
    });
    for (const r of rows) {
      const list = out.get(r.comparableKey) ?? [];
      list.push({
        priceMinor: r.priceMinor,
        currency: r.currency,
        observedAt: r.observedAt,
        available: r.available,
      });
      out.set(r.comparableKey, list);
    }
    return out;
  }

  async upsertDeal(d: DealRecord): Promise<void> {
    const data = {
      productType: d.productType,
      comparableKey: d.comparableKey,
      currentPriceMinor: d.currentPriceMinor,
      referencePriceMinor: d.referencePriceMinor,
      currency: d.currency,
      discountBps: d.discountBps,
      score: d.score.toFixed(2),
      evidence: d.evidence as Json,
      summary: d.summary as unknown as Json,
      verifiedAt: d.verifiedAt,
      expiresAt: d.expiresAt,
    };
    await this.db.deal.upsert({
      where: { offerId: d.offerId },
      create: { id: d.id, offerId: d.offerId, ...data },
      update: data,
    });
  }

  async removeDeal(offerId: string): Promise<void> {
    await this.db.deal.deleteMany({ where: { offerId } });
  }

  async listDeals(q: DealQuery): Promise<DealRecord[]> {
    const rows = await this.db.deal.findMany({
      where: {
        expiresAt: { gt: q.now },
        verifiedAt: { gte: q.verifiedSince },
        ...(q.productType ? { productType: q.productType } : {}),
        ...(q.origin ? { summary: { path: ['origin'], equals: q.origin } } : {}),
        ...(q.regionCode ? { summary: { path: ['regionCode'], equals: q.regionCode } } : {}),
      },
      orderBy: [{ score: 'desc' }, { discountBps: 'desc' }],
      take: q.limit,
    });
    return rows.map((r) => ({
      id: r.id,
      productType: r.productType,
      offerId: r.offerId,
      comparableKey: r.comparableKey,
      currentPriceMinor: r.currentPriceMinor,
      referencePriceMinor: r.referencePriceMinor,
      currency: r.currency,
      discountBps: r.discountBps,
      score: Number(r.score),
      evidence: r.evidence as Record<string, unknown>,
      summary: r.summary as unknown as DealSummary,
      verifiedAt: r.verifiedAt,
      expiresAt: r.expiresAt,
    }));
  }
}
