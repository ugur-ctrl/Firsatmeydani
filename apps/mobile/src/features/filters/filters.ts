import type { Board, FlightResult, HotelGroup, RoomResult } from '@firsatmeydani/api-client';
import { localHour } from '@/lib/format';

/* ------------------------------- Uçuş ------------------------------- */

export type DepartureBand = 'gece' | 'sabah' | 'ogle' | 'aksam';

export const DEPARTURE_BANDS: { id: DepartureBand; label: string; from: number; to: number }[] = [
  { id: 'gece', label: 'Gece (00–06)', from: 0, to: 6 },
  { id: 'sabah', label: 'Sabah (06–12)', from: 6, to: 12 },
  { id: 'ogle', label: 'Öğleden sonra (12–18)', from: 12, to: 18 },
  { id: 'aksam', label: 'Akşam (18–24)', from: 18, to: 24 },
];

export interface FlightFilters {
  /** null: hepsi · 0: aktarmasız · 1: en fazla 1 aktarma */
  maxStops: 0 | 1 | null;
  /** Yalnız kayıtlı (bagaj hakkı) dahil tarifeler */
  checkedBaggageOnly: boolean;
  departureBands: DepartureBand[];
  /** Toplam fiyat üst sınırı (kuruş) */
  maxTotalMinor: number | null;
}

export const DEFAULT_FLIGHT_FILTERS: FlightFilters = {
  maxStops: null,
  checkedBaggageOnly: false,
  departureBands: [],
  maxTotalMinor: null,
};

export function hasCheckedBaggage(r: FlightResult): boolean {
  const c = r.fare.baggage.checked;
  return !!c && (c.pieces > 0 || c.weightKg > 0);
}

export function bandOf(local: string): DepartureBand {
  const h = localHour(local);
  return DEPARTURE_BANDS.find((b) => h >= b.from && h < b.to)!.id;
}

export function applyFlightFilters(results: FlightResult[], f: FlightFilters): FlightResult[] {
  return results.filter((r) => {
    if (f.maxStops !== null && r.itinerary.stops > f.maxStops) return false;
    if (f.checkedBaggageOnly && !hasCheckedBaggage(r)) return false;
    if (f.departureBands.length && !f.departureBands.includes(bandOf(r.itinerary.departureLocal)))
      return false;
    if (f.maxTotalMinor !== null && r.price.total.amountMinor > f.maxTotalMinor) return false;
    return true;
  });
}

export function activeFlightFilterCount(f: FlightFilters): number {
  return (
    (f.maxStops !== null ? 1 : 0) +
    (f.checkedBaggageOnly ? 1 : 0) +
    (f.departureBands.length ? 1 : 0) +
    (f.maxTotalMinor !== null ? 1 : 0)
  );
}

/* ------------------------------- Otel ------------------------------- */

export type CancellationFilter = 'FREE' | 'PARTIAL' | 'NON_REFUNDABLE';

export const CANCELLATION_OPTIONS: { id: CancellationFilter; label: string }[] = [
  { id: 'FREE', label: 'Ücretsiz iptal' },
  { id: 'PARTIAL', label: 'Kısmi iade' },
  { id: 'NON_REFUNDABLE', label: 'İade edilemez' },
];

export const BOARD_LABELS: Record<Board, string> = {
  ROOM_ONLY: 'Yalnız oda',
  BED_AND_BREAKFAST: 'Oda + kahvaltı',
  HALF_BOARD: 'Yarım pansiyon',
  FULL_BOARD: 'Tam pansiyon',
  ALL_INCLUSIVE: 'Her şey dahil',
};

export interface HotelFilters {
  maxTotalMinor: number | null;
  stars: number[];
  boards: Board[];
  cancellation: CancellationFilter[];
}

export const DEFAULT_HOTEL_FILTERS: HotelFilters = {
  maxTotalMinor: null,
  stars: [],
  boards: [],
  cancellation: [],
};

export function cancellationKind(o: RoomResult): CancellationFilter {
  const c = o.cancellation;
  if (c.refundability === 'NON_REFUNDABLE') return 'NON_REFUNDABLE';
  if (c.refundability === 'REFUNDABLE' && c.freeCancellationUntil) return 'FREE';
  if (c.refundability === 'REFUNDABLE' && c.penaltyPercent === 0) return 'FREE';
  return 'PARTIAL';
}

function offerMatches(o: RoomResult, f: HotelFilters): boolean {
  if (f.maxTotalMinor !== null && o.price.total.amountMinor > f.maxTotalMinor) return false;
  if (f.boards.length && !f.boards.includes(o.board)) return false;
  if (f.cancellation.length && !f.cancellation.includes(cancellationKind(o))) return false;
  return true;
}

/** Tesis yıldızına göre eler; tesis içinde koşula uymayan odaları çıkarır, odası kalmayan tesisi gizler. */
export function applyHotelFilters(groups: HotelGroup[], f: HotelFilters): HotelGroup[] {
  const out: HotelGroup[] = [];
  for (const g of groups) {
    if (f.stars.length && !f.stars.includes(g.hotel.stars)) continue;
    const offers = g.offers.filter((o) => offerMatches(o, f));
    if (!offers.length) continue;
    const cheapest = offers.reduce((a, b) =>
      b.price.total.amountMinor < a.price.total.amountMinor ? b : a,
    );
    out.push({ ...g, offers, cheapestTotal: cheapest.price.total });
  }
  return out;
}

export function activeHotelFilterCount(f: HotelFilters): number {
  return (
    (f.maxTotalMinor !== null ? 1 : 0) +
    (f.stars.length ? 1 : 0) +
    (f.boards.length ? 1 : 0) +
    (f.cancellation.length ? 1 : 0)
  );
}

/* ------------------------------ Fiyat ------------------------------ */

/**
 * Fiyat filtresi seçenekleri: sonuçların fiyat aralığından 3 yuvarlak eşik (yaklaşık %25/%50/%75).
 * Kaydırıcı yerine düğme: küçük ekranda ve ekran okuyucuda daha erişilebilir.
 */
export function priceThresholds(totalsMinor: number[]): number[] {
  if (totalsMinor.length < 2) return [];
  const sorted = [...totalsMinor].sort((a, b) => a - b);
  const min = sorted[0]!;
  const max = sorted[sorted.length - 1]!;
  if (max - min < 100_00) return [];
  const step = max - min > 20_000_00 ? 1000_00 : max - min > 5_000_00 ? 500_00 : 100_00;
  const picks = [0.25, 0.5, 0.75].map((q) => Math.ceil((min + (max - min) * q) / step) * step);
  return [...new Set(picks)].filter((v) => v > min && v < max);
}

export function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}
