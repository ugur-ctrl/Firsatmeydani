import type { Money } from '@firsatmeydani/api-client';
import { tr } from '@/i18n/tr';

/**
 * Türkiye 2016'dan beri sabit UTC+03:00 (yaz saati yok). Hermes'te IANA saat dilimi desteği cihaza göre
 * değişebildiği için anlar +3 saat kaydırılıp UTC olarak biçimlenir — sonuç Europe/Istanbul ile aynıdır.
 */
export const TR_OFFSET_MS = 3 * 60 * 60 * 1000;

const moneyFormatters = new Map<string, Intl.NumberFormat>();

/** Tutar ile para birimi arasında bölünmez boşluk: satır sonunda "TL" tek başına kalmaz. */
const NBSP = '\u00a0';

function unit(currency: string): string {
  return currency === 'TRY' ? 'TL' : currency;
}

function formatter(digits: number): Intl.NumberFormat {
  const key = String(digits);
  let f = moneyFormatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat('tr-TR', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    moneyFormatters.set(key, f);
  }
  return f;
}

/**
 * `amountMinor` (kuruş) → "1.234,56 TL" (FG-05, METIN_REHBERI). TRY dışı para birimi ISO koduyla sonda:
 * "12,50 EUR". Eksi tutarlar "-1.234,56 TL".
 */
export function formatMoney(money: Pick<Money, 'amountMinor' | 'currency'>): string {
  return `${formatter(2).format(money.amountMinor / 100)}${NBSP}${unit(money.currency)}`;
}

/**
 * Tam TL'ye yuvarlanmış gösterim (filtre eşikleri, fark özetleri). Uğur kararı (21.12.2026): bütün tutarlar
 * iki ondalıkla yazılır, "1.234.567,00 TL"; bu yüzden yuvarlanmış tutar da ",00" ile biter: "2.500,00 TL".
 */
export function formatMoneyWhole(amountMinor: number, currency = 'TRY'): string {
  return `${formatter(2).format(Math.round(amountMinor / 100))}${NBSP}${unit(currency)}`;
}

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

/** `*Local` alanından saat: "2027-01-15T08:30:00+03:00" → "08:30" (ofset dönüştürülmez). */
export function formatLocalTime(local: string): string {
  const m = LOCAL_RE.exec(local);
  return m ? `${m[4]}:${m[5]}` : '';
}

/** `*Local` alanındaki saat (0–23). */
export function localHour(local: string): number {
  const m = LOCAL_RE.exec(local);
  return m ? Number(m[4]) : 0;
}

const dateTimeFmt = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});

const MONTHS_SHORT = [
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

interface DayParts {
  y: number;
  m: number;
  d: number;
  /** 0 = Pazartesi … 6 = Pazar */
  wd: number;
}

function dayParts(dayOrLocal: string): DayParts | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dayOrLocal);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const wd = (new Date(Date.UTC(y, mo - 1, d)).getUTCDay() + 6) % 7;
  return { y, m: mo, d, wd };
}

export interface DayFormatOptions {
  /** Yıl yazılmaz ("Cmt, 26 Ara"). */
  short?: boolean;
  /** Gün adı başta (varsayılan). Aralık ve zaman damgalarında `false`. */
  weekday?: boolean;
}

function joinDay(p: DayParts, opts: DayFormatOptions): string {
  const core = `${p.d} ${MONTHS_SHORT[p.m - 1]}${opts.short ? '' : ` ${p.y}`}`;
  return opts.weekday === false ? core : `${tr.time.weekdaysShort[p.wd]}, ${core}`;
}

/**
 * Takvim günü (YYYY-MM-DD) veya `*Local` alanı → "Cum, 15 Oca 2027" (FG-10). Ay ve gün adları sabit tablodan
 * gelir; Hermes'teki Intl verisine bağlı değildir.
 */
export function formatDay(dayOrLocal: string, opts: DayFormatOptions = {}): string {
  const p = dayParts(dayOrLocal);
  return p ? joinDay(p, opts) : dayOrLocal;
}

/**
 * İki gün arası (FG-10). Gün adı varsayılan olarak yazılmaz; aynı yıl içinde yıl yalnız sonda:
 * "19 Kas – 19 Ara 2026", yıllar farklıysa "28 Ara 2026 – 3 Oca 2027".
 */
export function formatDayRange(
  from: string,
  to: string,
  opts: { weekday?: boolean; short?: boolean } = {},
): string {
  const a = dayParts(from);
  const b = dayParts(to);
  if (!a || !b) return `${from} – ${to}`;
  const weekday = opts.weekday ?? false;
  const sameYear = a.y === b.y;
  return `${joinDay(a, { weekday, short: sameYear || opts.short })} – ${joinDay(b, { weekday, short: opts.short })}`;
}

/** UTC an → Türkiye saatiyle "18 Ara 2026 14:05". */
export function formatInstantTR(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  return dateTimeFmt.format(new Date(t + TR_OFFSET_MS));
}

/** 150 → "2 sa 30 dk" */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return tr.time.minutes(m);
  return m === 0 ? tr.time.hours(h) : tr.time.hoursMinutes(h, m);
}

/** Son doğrulama zamanı: "az önce doğrulandı", "4 dk önce doğrulandı", "2 sa önce doğrulandı". */
export function formatVerifiedAgo(iso: string, now: Date = new Date()): string {
  const diffMs = now.getTime() - Date.parse(iso);
  if (Number.isNaN(diffMs)) return tr.time.unknown;
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return tr.time.justVerified;
  if (min < 60) return tr.time.minutesAgo(min);
  const h = Math.floor(min / 60);
  if (h < 24) return tr.time.hoursAgo(h);
  return tr.time.verifiedOn(formatInstantTR(iso));
}
