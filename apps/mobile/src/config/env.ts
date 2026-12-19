/**
 * İstemci ayarları. Expo yalnız `EXPO_PUBLIC_` önekli değişkenleri pakete gömer; buraya sır yazılmaz.
 */
export type BookingApiMode = 'mock' | 'live';

export function parseBookingApiMode(value: string | undefined): BookingApiMode {
  if (value === undefined || value === '' || value === 'mock') return 'mock';
  if (value === 'live') return 'live';
  throw new Error(
    `EXPO_PUBLIC_BOOKING_API yalnız "mock" veya "live" olabilir (gelen: "${value}").`,
  );
}

export const config = {
  /** Arama, teklif, reprice, fırsat ve sağlayıcı sağlığı her zaman bu API'ye gider. */
  apiUrl: (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/v1').replace(/\/$/, ''),
  /**
   * Kimlik / rezervasyon / ödeme uçlarının kaynağı. `mock`: cihaz içi, sözleşmeye birebir uyan katman
   * (src/api/mock). `live`: aynı istemci arayüzüyle gerçek API (Aşama 4 birleşince).
   */
  bookingApi: parseBookingApiMode(process.env.EXPO_PUBLIC_BOOKING_API),
} as const;
