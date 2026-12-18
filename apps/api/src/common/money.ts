/**
 * Para: tutarlar daima kuruş (minor unit) cinsinden tamsayıdır. Float aritmetiği kullanılmaz;
 * kur dönüşümü BigInt ile yapılır ve yarım-yukarı yuvarlanır.
 */
export interface Money {
  amountMinor: number;
  currency: string;
}

/** Prisma `Int` sütunlarının üst sınırı (21.474.836,47). Aşan teklif reddedilir. */
export const MAX_MINOR = 2_147_483_647;

export function money(amountMinor: number, currency: string): Money {
  assertMinor(amountMinor);
  return { amountMinor, currency };
}

export function assertMinor(v: number): void {
  if (!Number.isSafeInteger(v) || v < 0 || v > MAX_MINOR) {
    throw new RangeError(`Geçersiz tutar (kuruş): ${v}`);
  }
}

/** Ondalık oran metnini ("49.500000") 1e6 ölçekli BigInt'e çevirir. */
export function parseRateMicro(rate: string): bigint {
  if (!/^\d+(\.\d{1,6})?$/.test(rate)) throw new RangeError(`Geçersiz kur: ${rate}`);
  const [int, frac = ''] = rate.split('.');
  return BigInt(int) * 1_000_000n + BigInt(frac.padEnd(6, '0'));
}

/** amountMinor × oran, yarım-yukarı yuvarlama (negatif tutar desteklenmez). */
export function multiplyMinor(amountMinor: number, rateMicro: bigint): number {
  const product = BigInt(amountMinor) * rateMicro;
  const result = (product + 500_000n) / 1_000_000n;
  return Number(result);
}

/** Tamsayı oranlı yüzde: amount × pct / 100, yarım-yukarı. */
export function percentOf(amountMinor: number, pct: number): number {
  return Math.round((amountMinor * pct) / 100);
}
