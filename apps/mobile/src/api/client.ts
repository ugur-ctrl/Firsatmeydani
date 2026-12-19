import { IdempotencyKeys, createApiClient, type FirsatmeydaniApi } from '@firsatmeydani/api-client';
import * as Crypto from 'expo-crypto';
import { config } from '@/config/env';

let accessToken: string | null = null;

/** Oturum durumu (state/auth) erişim jetonunu buraya yazar; istemci her istekte okur. */
export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export const uuid = (): string => Crypto.randomUUID();

/** Tek API istemcisi (şemadan üretilmiş tiplerle). Arama/teklif/fırsat uçları daima buradan. */
export const api: FirsatmeydaniApi = createApiClient({
  baseUrl: config.apiUrl,
  getAccessToken,
  idempotency: new IdempotencyKeys(uuid),
});
