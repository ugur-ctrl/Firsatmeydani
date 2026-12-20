/** Personel formlarının istemci tarafı denetimleri (sunucu aynı kuralları yeniden uygular). */

export const REASON_MIN = 10;
export const REASON_MAX = 500;

export function isValidReason(text: string): boolean {
  const t = text.trim();
  return t.length >= REASON_MIN && t.length <= REASON_MAX;
}

export function isTotpCode(code: string): boolean {
  return /^[0-9]{6}$/.test(code.trim());
}

/** Sözleşmedeki desen: 4×4 Base32, tireler isteğe bağlı. */
export function normalizeRecoveryCode(code: string): string | null {
  const t = code.trim().toUpperCase().replace(/\s+/g, '');
  return /^[A-Z2-7]{4}-?[A-Z2-7]{4}-?[A-Z2-7]{4}-?[A-Z2-7]{4}$/.test(t) ? t : null;
}

export function isProviderReference(ref: string): boolean {
  return /^[A-Za-z0-9-]{4,64}$/.test(ref.trim());
}

/** "1.234,56" / "150" / "150,5" → kuruş. Geçersiz veya ≤0 ise null. */
export function parseAmountMinor(text: string): number | null {
  const t = text.trim().replace(/\s|TL$/gi, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(t)) return null;
  const [whole, frac = ''] = t.replace(/\./g, '').split(',');
  const minor = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

/** "05.03.2027" → 2027-03-05 (Türkiye günü başlangıcı, UTC+3) ISO anı; geçersizse null. */
export function parseTrDate(text: string, endOfDay = false): Date | null {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const utc = Date.UTC(y, mo - 1, d, endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0);
  const check = new Date(utc);
  if (check.getUTCDate() !== d || check.getUTCMonth() !== mo - 1) return null;
  return new Date(utc - 3 * 3_600_000 + (endOfDay ? 999 : 0));
}

export const RECONCILIATION_MAX_DAYS = 31;

export type RangeResult =
  { ok: true; from: string; to: string } | { ok: false; error: 'invalid' | 'tooLong' };

/** Mutabakat aralığı: geçerli tarihler, bitiş ≥ başlangıç, en fazla 31 gün. */
export function parseRange(fromText: string, toText: string): RangeResult {
  const from = parseTrDate(fromText);
  const to = parseTrDate(toText, true);
  if (!from || !to || to <= from) return { ok: false, error: 'invalid' };
  if (to.getTime() - from.getTime() > RECONCILIATION_MAX_DAYS * 86_400_000) {
    return { ok: false, error: 'tooLong' };
  }
  return { ok: true, from: from.toISOString(), to: to.toISOString() };
}

/** Date → "GG.AA.YYYY" (Türkiye saatiyle). */
export function toTrDate(date: Date): string {
  const tr = new Date(date.getTime() + 3 * 3_600_000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(tr.getUTCDate())}.${p(tr.getUTCMonth() + 1)}.${tr.getUTCFullYear()}`;
}
