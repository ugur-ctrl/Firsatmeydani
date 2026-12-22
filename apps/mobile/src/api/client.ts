import {
  IdempotencyKeys,
  createApiClient,
  createRefreshingFetch,
  type FirsatmeydaniApi,
} from '@firsatmeydani/api-client';
import * as Crypto from 'expo-crypto';
import { config } from '@/config/env';
import { createMockCatalogApi } from './mock/mockCatalogApi';

let accessToken: string | null = null;

/** Oturum durumu (state/auth) erişim jetonunu buraya yazar; istemci her istekte okur. */
export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

interface SessionHandlers {
  /** Refresh jetonuyla yeni erişim jetonu alır; alamazsa null. */
  refresh: () => Promise<string | null>;
  /** Yenileme başarısız: oturumu kapat, girişe yönlendir. */
  onExpired: () => void;
}

let handlers: SessionHandlers | null = null;

/** AuthProvider oturum yenileme/sona erme davranışını buraya bağlar (401 → bir kez yenile → tekrarla). */
export function setSessionHandlers(next: SessionHandlers | null): void {
  handlers = next;
}

export const uuid = (): string => Crypto.randomUUID();

const remote = createApiClient({
  baseUrl: config.apiUrl,
  getAccessToken,
  fetch: createRefreshingFetch({
    refresh: () => handlers?.refresh() ?? Promise.resolve(null),
    onExpired: () => handlers?.onExpired(),
  }),
  idempotency: new IdempotencyKeys(uuid),
});

/**
 * Tek API istemcisi (şemadan üretilmiş tiplerle). Sunucusuz test sürümünde arama/teklif/fırsat uçları
 * cihaz içi katalogdan gelir.
 */
export const api: FirsatmeydaniApi = config.serverless
  ? { ...remote, ...createMockCatalogApi() }
  : remote;
