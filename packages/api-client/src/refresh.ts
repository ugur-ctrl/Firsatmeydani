/**
 * Süresi dolmuş erişim jetonu için tek seferlik yenileme: Bearer'lı bir istek 401 alırsa `refresh()` bir kez
 * çağrılır (eşzamanlı 401'ler aynı yenilemeyi bekler), istek yeni jetonla bir kez tekrarlanır. Yenileme
 * başarısızsa `onExpired()` çağrılır ve ilk 401 yanıtı döner (ekran oturum açmaya yönlendirir).
 *
 * `/auth/*` uçları (giriş, yenileme, çıkış, MFA) asla yenileme tetiklemez; döngü olmaz.
 */
export interface TokenRefreshOptions {
  /** Yeni erişim jetonunu döndürür; oturum yenilenemiyorsa null. */
  refresh: () => Promise<string | null>;
  onExpired?: () => void;
  fetch?: typeof fetch;
}

const AUTH_PATH = /\/auth\//;

export function createRefreshingFetch(options: TokenRefreshOptions): typeof fetch {
  let inFlight: Promise<string | null> | null = null;
  const base = (): typeof fetch => options.fetch ?? globalThis.fetch;

  const refreshOnce = (): Promise<string | null> => {
    if (!inFlight) {
      inFlight = options
        .refresh()
        .catch(() => null)
        .finally(() => {
          inFlight = null;
        });
    }
    return inFlight;
  };

  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const hadBearer = /^Bearer /.test(request.headers.get('Authorization') ?? '');
    const retryCopy =
      hadBearer && !AUTH_PATH.test(new URL(request.url).pathname) ? request.clone() : null;
    const response = await base()(request);
    if (response.status !== 401 || !retryCopy) return response;
    const token = await refreshOnce();
    if (!token) {
      options.onExpired?.();
      return response;
    }
    retryCopy.headers.set('Authorization', `Bearer ${token}`);
    const retried = await base()(retryCopy);
    if (retried.status === 401) options.onExpired?.();
    return retried;
  }) as typeof fetch;
}
