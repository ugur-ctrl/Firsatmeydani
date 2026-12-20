/**
 * Saat dilimi yardımcıları. Türkiye (Europe/Istanbul) UTC+3'tür ve yaz saati uygulamaz; yabancı
 * havalimanları (ör. Europe/Berlin) yaz saati uygular. Tüm anlar UTC `Date` olarak tutulur, yerel
 * gösterim ofsetli ISO 8601 metniyle verilir.
 */
export const TR_TZ = 'Europe/Istanbul';

const dtfCache = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = dtfCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'longOffset',
    });
    dtfCache.set(tz, f);
  }
  return f;
}

interface LocalParts {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
  offset: string; // "+03:00"
}

function parts(date: Date, tz: string): LocalParts {
  const out: Record<string, string> = {};
  for (const p of formatter(tz).formatToParts(date)) out[p.type] = p.value;
  const name = out.timeZoneName ?? 'GMT';
  const offset = name === 'GMT' ? '+00:00' : name.replace('GMT', '');
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour,
    minute: out.minute,
    second: out.second,
    offset,
  };
}

/** Verilen anın saat dilimindeki ofseti (dakika). */
export function offsetMinutes(date: Date, tz: string): number {
  const { offset } = parts(date, tz);
  const sign = offset.startsWith('-') ? -1 : 1;
  const [h, m] = offset.slice(1).split(':').map(Number);
  return sign * (h * 60 + m);
}

/** "2027-01-10T08:30:00+03:00" biçiminde yerel ISO metni. */
export function toLocalIso(date: Date, tz: string): string {
  const p = parts(date, tz);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}${p.offset}`;
}

/** Anın saat dilimindeki takvim günü (YYYY-MM-DD). */
export function localDate(date: Date, tz: string = TR_TZ): string {
  const p = parts(date, tz);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Yerel tarih + gün içi dakika → UTC an. Yaz saati geçişlerinde iki geçişli düzeltme yapar. */
export function zonedToUtc(isoDate: string, minuteOfDay: number, tz: string): Date {
  const [y, mo, d] = isoDate.split('-').map(Number);
  const naive = Date.UTC(y, mo - 1, d, 0, minuteOfDay);
  let guess = naive - offsetMinutes(new Date(naive), tz) * 60_000;
  guess = naive - offsetMinutes(new Date(guess), tz) * 60_000;
  return new Date(guess);
}

/** YYYY-MM-DD gün farkı (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function addDays(isoDate: string, days: number): string {
  const t = Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

const TR_MONTHS = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
];

/** Metin rehberi biçimi: "26 Ara 2026 14:00 (TR saati)". */
export function formatTrDateTime(date: Date): string {
  const p = parts(date, TR_TZ);
  return `${Number(p.day)} ${TR_MONTHS[Number(p.month) - 1]} ${p.year} ${p.hour}:${p.minute} (TR saati)`;
}
