import type { Money } from '@firsatmeydani/api-client';

/**
 * Türkiye 2016'dan beri sabit UTC+03:00 (yaz saati yok). Hermes'te IANA saat dilimi desteği cihaza göre
 * değişebildiği için anlar +3 saat kaydırılıp UTC olarak biçimlenir — sonuç Europe/Istanbul ile aynıdır.
 */
export const TR_OFFSET_MS = 3 * 60 * 60 * 1000;

const moneyFormatters = new Map<string, Intl.NumberFormat>();

/** `amountMinor` (kuruş) → "₺1.234,56". Para birimi API'den gelir (görüntüleme TRY). */
export function formatMoney(money: Pick<Money, 'amountMinor' | 'currency'>): string {
  let f = moneyFormatters.get(money.currency);
  if (!f) {
    f = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: money.currency });
    moneyFormatters.set(money.currency, f);
  }
  return f.format(money.amountMinor / 100);
}

/** Kuruş yuvarlanmış, kuruşsuz kısa gösterim (filtre eşikleri, fark özetleri). */
export function formatMoneyWhole(amountMinor: number, currency = 'TRY'): string {
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(Math.round(amountMinor / 100));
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

const dateFmt = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  weekday: 'short',
  timeZone: 'UTC',
});
const dateFmtShort = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'short',
  weekday: 'short',
  timeZone: 'UTC',
});
const dateTimeFmt = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});

/** Takvim günü (YYYY-MM-DD) veya `*Local` alanı → "15 Oca 2027 Cum". */
export function formatDay(dayOrLocal: string, opts: { short?: boolean } = {}): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dayOrLocal);
  if (!m) return dayOrLocal;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return (opts.short ? dateFmtShort : dateFmt).format(d);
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
  if (h === 0) return `${m} dk`;
  return m === 0 ? `${h} sa` : `${h} sa ${m} dk`;
}

/** Son doğrulama zamanı: "az önce doğrulandı", "4 dk önce doğrulandı", "2 sa önce doğrulandı". */
export function formatVerifiedAgo(iso: string, now: Date = new Date()): string {
  const diffMs = now.getTime() - Date.parse(iso);
  if (Number.isNaN(diffMs)) return 'doğrulama zamanı bilinmiyor';
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'az önce doğrulandı';
  if (min < 60) return `${min} dk önce doğrulandı`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} sa önce doğrulandı`;
  return `${formatInstantTR(iso)} tarihinde doğrulandı`;
}

export function pluralCount(n: number, word: string): string {
  return `${n} ${word}`;
}
