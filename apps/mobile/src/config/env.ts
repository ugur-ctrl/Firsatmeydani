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

/**
 * Arama/teklif/fırsat kaynağı. `api` (varsayılan): EXPO_PUBLIC_API_URL. `mock`: sunucusuz test sürümü,
 * veri cihaz içinde üretilir. Cihaz içi teklifle gerçek API'de rezervasyon açılamayacağı için `mock`,
 * yalnız cihaz içi rezervasyonla birlikte kullanılabilir.
 */
export function parseCatalogMode(
  value: string | undefined,
  booking: BookingApiMode,
): 'mock' | 'api' {
  if (value === undefined || value === '' || value === 'api') return 'api';
  if (value !== 'mock')
    throw new Error(
      `EXPO_PUBLIC_CATALOG_API yalnız "mock" veya "api" olabilir (gelen: "${value}").`,
    );
  if (booking !== 'mock')
    throw new Error('EXPO_PUBLIC_CATALOG_API=mock, EXPO_PUBLIC_BOOKING_API=mock gerektirir.');
  return 'mock';
}

export const config = {
  /** Arama, teklif, reprice, fırsat ve sağlayıcı sağlığı bu API'ye gider (`serverless` değilse). */
  apiUrl: (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/v1').replace(/\/$/, ''),
  /**
   * Kimlik / rezervasyon / ödeme uçlarının kaynağı. `mock`: cihaz içi, sözleşmeye birebir uyan katman
   * (src/api/mock). `live`: aynı istemci arayüzüyle gerçek API (Aşama 4 birleşince).
   */
  bookingApi: parseBookingApiMode(process.env.EXPO_PUBLIC_BOOKING_API),
  /** Sunucusuz test sürümü: hiçbir API çağrısı yapılmaz, personel paneli kapalıdır. */
  serverless:
    parseCatalogMode(
      process.env.EXPO_PUBLIC_CATALOG_API,
      parseBookingApiMode(process.env.EXPO_PUBLIC_BOOKING_API),
    ) === 'mock',
} as const;
