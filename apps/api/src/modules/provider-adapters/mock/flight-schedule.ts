/**
 * MOCK uçuş tarifesi üreticisi. Taşıyıcıların günlük sabit seferleri hat ve slot bazında
 * deterministiktir; aynı uçuşu birden çok mock sağlayıcı satabilir (eşleştirme senaryosu).
 * Kalkış saatleri kalkış havalimanının yerel saatidir.
 */
import { zonedToUtc } from '../../../common/time';
import { AIRPORTS, CARRIERS, Carrier, distanceKm } from './reference-data';
import { pickInt } from './prng';

export interface ScheduledLeg {
  carrierCode: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureAt: Date;
  arrivalAt: Date;
  km: number;
}

export type Itinerary = ScheduledLeg[];

const WINDOWS: [number, number][] = [
  [6 * 60, 9 * 60 + 30],
  [11 * 60, 14 * 60 + 30],
  [17 * 60, 21 * 60 + 30],
  [9 * 60 + 35, 10 * 60 + 55],
];

function serves(c: Carrier, a: string, b: string): boolean {
  return c.routes.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

function round5(n: number): number {
  return Math.round(n / 5) * 5;
}

export function directLegs(c: Carrier, from: string, to: string, date: string): ScheduledLeg[] {
  if (!serves(c, from, to)) return [];
  const a = AIRPORTS[from];
  const b = AIRPORTS[to];
  const km = distanceKm(a, b);
  const domestic = a.countryCode === 'TR' && b.countryCode === 'TR';
  const isHubRoute = c.hub === from || c.hub === to;
  const slots = isHubRoute ? (domestic ? 4 : 2) : 1;
  const minutes: number[] = [];
  for (let i = 0; i < slots; i++) {
    const [lo, hi] = WINDOWS[i % WINDOWS.length];
    minutes.push(lo + round5(pickInt(0, hi - lo, c.code, from, to, i, 'slot')));
  }
  // Gece yarısı sonrası sefer (00:50 yerel): UTC'de bir önceki güne düşer.
  if (c.redEye && (from === 'IST' || from === 'SAW')) minutes.push(50);
  const durationMin = round5((km / 760) * 60 + 40);
  return minutes.map((m, i) => {
    const departureAt = zonedToUtc(date, m, a.timezone);
    const number = pickInt(100, 2899, c.code, from, to, i, 'no');
    return {
      carrierCode: c.code,
      flightNumber: `${c.code}${number}`,
      origin: from,
      destination: to,
      departureAt,
      arrivalAt: new Date(departureAt.getTime() + durationMin * 60_000),
      km,
    };
  });
}

/** Tarih için tüm uygun güzergahlar (direkt + aktarma, aynı taşıyıcı, 60–300 dk bağlantı). */
export function itineraries(
  carrierCode: string,
  from: string,
  to: string,
  date: string,
): Itinerary[] {
  const c = CARRIERS[carrierCode];
  if (!c) return [];
  const direct = directLegs(c, from, to, date);
  if (direct.length) return direct.map((l) => [l]);
  const hub = c.hub;
  if (!hub || hub === from || hub === to) return [];
  const first = directLegs(c, from, hub, date);
  if (!first.length) return [];
  const nextDay = new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const second = [...directLegs(c, hub, to, date), ...directLegs(c, hub, to, nextDay)];
  const out: Itinerary[] = [];
  for (const l1 of first) {
    for (const l2 of second) {
      const layover = (l2.departureAt.getTime() - l1.arrivalAt.getTime()) / 60_000;
      if (layover >= 60 && layover <= 300) out.push([l1, l2]);
    }
  }
  return out.slice(0, 3);
}

export function itineraryKey(it: Itinerary): string {
  return it.map((l) => `${l.flightNumber}@${l.departureAt.toISOString()}`).join('+');
}
