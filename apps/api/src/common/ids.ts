import { randomBytes } from 'node:crypto';

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** Kriptografik rastgele base62 metin (tahmin edilemez kimlik/jeton). */
export function randomBase62(length: number): string {
  let out = '';
  while (out.length < length) {
    for (const b of randomBytes(length * 2)) {
      // 62 * 4 = 248: önyargısız seçim için 248 ve üstü atılır.
      if (b < 248) out += ALPHABET[b % 62];
      if (out.length === length) break;
    }
  }
  return out;
}

/** Önekli kimlik: `bk_`, `ps_`, `pay_`, `rf_`, `cr_`, `usr_`, `ntf_`, `ob_`, `ae_`, `tr_` ... */
export function newId(prefix: string, length = 24): string {
  return `${prefix}_${randomBase62(length)}`;
}

/** Opak jeton (refresh, misafir erişimi): 32 bayt, base64url. */
export function opaqueToken(prefix: string): string {
  return `${prefix}_${randomBytes(32).toString('base64url')}`;
}
