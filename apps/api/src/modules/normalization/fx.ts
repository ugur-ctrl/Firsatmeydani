import { assertMinor, multiplyMinor, parseRateMicro } from '../../common/money';

/**
 * MOCK döviz kuru tablosu (X → TRY). Gerçek piyasa kuru DEĞİLDİR; yalnız para birimi dönüşüm
 * akışını sınamak içindir. Canlıda lisanslı bir kur kaynağı ve kurun teklif anında sabitlenmesi
 * gerekir (açık karar).
 */
export const MOCK_FX_TABLE = {
  source: 'MOCK_FX_TABLE' as const,
  asOf: '2026-12-18',
  rates: { TRY: '1', EUR: '49.800000', USD: '42.900000' } as Record<string, string>,
};

export const DISPLAY_CURRENCY = 'TRY';

export interface FxInfo {
  from: string;
  to: 'TRY';
  rate: string;
  source: 'MOCK_FX_TABLE';
  asOf: string;
}

export function isSupportedCurrency(c: string): boolean {
  return Object.prototype.hasOwnProperty.call(MOCK_FX_TABLE.rates, c);
}

/** Bir tutarı TRY'ye çevirir (kuruş, yarım-yukarı). */
export function toTry(amountMinor: number, currency: string): number {
  assertMinor(amountMinor);
  if (currency === 'TRY') return amountMinor;
  const rate = MOCK_FX_TABLE.rates[currency];
  if (!rate) throw new RangeError(`Desteklenmeyen para birimi: ${currency}`);
  const out = multiplyMinor(amountMinor, parseRateMicro(rate));
  assertMinor(out);
  return out;
}

export function fxInfo(currency: string): FxInfo | null {
  if (currency === 'TRY') return null;
  return {
    from: currency,
    to: 'TRY',
    rate: MOCK_FX_TABLE.rates[currency],
    source: MOCK_FX_TABLE.source,
    asOf: MOCK_FX_TABLE.asOf,
  };
}
