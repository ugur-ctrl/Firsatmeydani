export const SEARCH_CONFIG = Symbol('SEARCH_CONFIG');

export interface SearchConfig {
  /** Bu süreden eski doğrulanmış fiyat stale sayılır ve aramada gizlenir. */
  offerMaxAgeMs: number;
  /** Aynı (comparableKey, sağlayıcı, fiyat) gözlemi bu süre içinde tekrar kaydedilmez. */
  observationDedupMs: number;
}
