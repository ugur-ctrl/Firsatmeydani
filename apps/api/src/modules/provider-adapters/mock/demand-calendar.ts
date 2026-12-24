/**
 * Kurgusal fiyatların takvim dalgalanması: haftanın günü, mevsim ve yoğun dönemler. Gerçek tarife veya
 * resmî tatil bilgisi değildir (dini bayram aralıkları takvim hesabıdır). Mobil uygulamanın sunucusuz
 * kataloğu aynı çarpanları kullanır (apps/mobile/src/api/mock/catalogData.ts).
 */
const PEAKS: [string, string, number][] = [
  ['2026-12-29', '2027-01-03', 1.2],
  ['2027-01-22', '2027-02-07', 1.1],
  ['2027-03-06', '2027-03-14', 1.25],
  ['2027-05-13', '2027-05-23', 1.25],
  ['2027-12-29', '2028-01-02', 1.2],
];
/** Pazar → Cumartesi */
const FLIGHT_WEEK = [1.12, 1.04, 0.93, 0.92, 1, 1.14, 0.97];
/** Ocak → Aralık */
const COAST_SEASON = [0.72, 0.72, 0.8, 0.95, 1.1, 1.3, 1.5, 1.55, 1.25, 1, 0.78, 0.75];

const peak = (date: string) => PEAKS.find(([a, b]) => date >= a && date <= b)?.[2] ?? 1;
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const month = (date: string) => Number(date.slice(5, 7));

export function flightDayFactor(date: string): number {
  const summer = month(date) >= 6 && month(date) <= 9 ? 1.2 : 1;
  return FLIGHT_WEEK[weekday(date)] * summer * peak(date);
}

/** Cuma ve cumartesi geceleri pahalıdır; sahilde ayrıca mevsim belirler. */
export function hotelNightFactor(date: string, coastal: boolean): number {
  const weekend = weekday(date) >= 5 ? 1.12 : 1;
  return weekend * peak(date) * (coastal ? COAST_SEASON[month(date) - 1] : 1);
}

/** Sabah ve akşam iş saatleri pahalı, öğle ucuz (yerel kalkış dakikası). */
export function departureTimeFactor(minuteOfDay: number): number {
  if (minuteOfDay < 300) return 0.85;
  if (minuteOfDay < 570) return 1.06;
  if (minuteOfDay >= 1020) return 1.09;
  return minuteOfDay >= 660 && minuteOfDay < 870 ? 0.9 : 0.97;
}
