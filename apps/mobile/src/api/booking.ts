/**
 * Rezervasyon / kimlik / ödeme veri kaynağı seçimi — TEK AYAR: `EXPO_PUBLIC_BOOKING_API`.
 *
 *   mock (varsayılan) → createMockBookingApi: cihaz içi, sözleşmeye birebir uyan katman
 *   live              → api (packages/api-client): gerçek API'nin /auth, /me, /bookings uçları
 *
 * Her ikisi de `BookingApi` arayüzünü uygular; ekranlar yalnız `bookingApi`'yi kullanır. Aşama 4 birleşince
 * `.env`'de `EXPO_PUBLIC_BOOKING_API=live` yapılır; kodda değişiklik gerekmez.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import type { BookingApi } from '@firsatmeydani/api-client';
import { config, type BookingApiMode } from '@/config/env';
import { api, getAccessToken, uuid } from './client';
import { createMockBookingApi, type MockBookingApi, type MockDb } from './mock/mockBookingApi';
import { loadMockSettings } from './mock/settings';

const MOCK_DB_KEY = 'fm.mock.db.v1';

function buildMock(): MockBookingApi {
  return createMockBookingApi({
    catalog: api,
    storage: {
      load: async () => {
        const raw = await AsyncStorage.getItem(MOCK_DB_KEY);
        return raw ? (JSON.parse(raw) as MockDb) : null;
      },
      save: (db) => AsyncStorage.setItem(MOCK_DB_KEY, JSON.stringify(db)),
    },
    settings: loadMockSettings,
    getAccessToken,
    uuid,
    hash: (s) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, s),
  });
}

export const bookingApiMode: BookingApiMode = config.bookingApi;

export const mockBookingApi: MockBookingApi | null = bookingApiMode === 'mock' ? buildMock() : null;

export const bookingApi: BookingApi = mockBookingApi ?? api;
