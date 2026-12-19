import type { Env } from '../../config/env';

export const BOOKING_CONFIG = Symbol('BOOKING_CONFIG');

export interface BookingConfig {
  paymentWindowMs: number;
  /** Ödeme oturumu açılırken fiyat teyidinin en fazla yaşı (sözleşme: 15 dk). */
  priceMaxAgeMs: number;
  /** Ödeme oturumu (hosted checkout) ömrü. */
  sessionTtlMs: number;
  publicBaseUrl: string;
  returnUrlAllowlist: string[];
  pollIntervalMs: number;
  pollMax: number;
}

export function bookingConfigFromEnv(env: Env): BookingConfig {
  return {
    paymentWindowMs: env.BOOKING_PAYMENT_WINDOW_MINUTES * 60_000,
    priceMaxAgeMs: 15 * 60_000,
    sessionTtlMs: 15 * 60_000,
    publicBaseUrl: env.PUBLIC_BASE_URL.replace(/\/+$/, ''),
    returnUrlAllowlist: env.PAYMENT_RETURN_URL_ALLOWLIST.split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    pollIntervalMs: env.PROVIDER_POLL_INTERVAL_MS,
    pollMax: env.PROVIDER_POLL_MAX,
  };
}

/**
 * Açık yönlendirme engeli: dönüş adresi izinli öneklerden biriyle başlamalı. Önek karşılaştırması
 * ayrıştırılmış URL üzerinden yapılır (kullanıcı bilgisi `user@host` hilesi, farklı port vb. reddedilir).
 */
export function isAllowedReturnUrl(url: string, allowlist: string[]): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password) return false;
  if (
    !['http:', 'https:'].includes(parsed.protocol) &&
    !/^[a-z][a-z0-9+.-]*:$/.test(parsed.protocol)
  ) {
    return false;
  }
  if (['javascript:', 'data:', 'vbscript:', 'file:'].includes(parsed.protocol)) return false;
  return allowlist.some((prefix) => {
    let p: URL;
    try {
      p = new URL(prefix);
    } catch {
      return false;
    }
    if (p.protocol !== parsed.protocol) return false;
    if (p.protocol === 'http:' || p.protocol === 'https:') {
      return p.host === parsed.host && parsed.pathname.startsWith(p.pathname);
    }
    // Uygulama şeması (ör. firsatmeydani://): ham önek karşılaştırması.
    return url.startsWith(prefix);
  });
}

/** CSP form-action için izinli kaynak listesi (origin veya şema). */
export function allowlistSources(allowlist: string[]): string[] {
  const out = new Set<string>();
  for (const prefix of allowlist) {
    try {
      const p = new URL(prefix);
      out.add(p.protocol === 'http:' || p.protocol === 'https:' ? p.origin : p.protocol);
    } catch {
      // geçersiz önek yok sayılır
    }
  }
  return [...out];
}
