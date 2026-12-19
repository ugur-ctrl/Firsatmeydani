/**
 * Arama formunda seçilebilen havalimanları ve otel bölgeleri.
 *
 * NOT (sözleşme eksiği): API'de konum/havalimanı listesi ucu yok. Bu liste, API'nin mock katalogundaki
 * (apps/api/src/modules/provider-adapters/mock/reference-data.ts) kodlarla elle eşlendi. Ülke kodu
 * dış hat (pasaport zorunluluğu) kararı için kullanılır. Bir `/locations` ucu eklenince buradan kaldırılmalı.
 */
export interface Airport {
  code: string;
  city: string;
  name: string;
  countryCode: string;
}

export const AIRPORTS: Airport[] = [
  { code: 'IST', city: 'İstanbul', name: 'İstanbul Havalimanı', countryCode: 'TR' },
  { code: 'SAW', city: 'İstanbul', name: 'Sabiha Gökçen Havalimanı', countryCode: 'TR' },
  { code: 'ESB', city: 'Ankara', name: 'Esenboğa Havalimanı', countryCode: 'TR' },
  { code: 'ADB', city: 'İzmir', name: 'Adnan Menderes Havalimanı', countryCode: 'TR' },
  { code: 'AYT', city: 'Antalya', name: 'Antalya Havalimanı', countryCode: 'TR' },
  { code: 'DLM', city: 'Dalaman', name: 'Dalaman Havalimanı', countryCode: 'TR' },
  { code: 'BJV', city: 'Bodrum', name: 'Milas-Bodrum Havalimanı', countryCode: 'TR' },
  { code: 'TZX', city: 'Trabzon', name: 'Trabzon Havalimanı', countryCode: 'TR' },
  { code: 'BER', city: 'Berlin', name: 'Berlin Brandenburg Havalimanı', countryCode: 'DE' },
  { code: 'AMS', city: 'Amsterdam', name: 'Amsterdam Schiphol Havalimanı', countryCode: 'NL' },
  { code: 'CDG', city: 'Paris', name: 'Paris Charles de Gaulle Havalimanı', countryCode: 'FR' },
  { code: 'DXB', city: 'Dubai', name: 'Dubai Uluslararası Havalimanı', countryCode: 'AE' },
];

export interface Region {
  code: string;
  name: string;
}

/** Otel bölgeleri (mock katalogda tesisi olan bölgeler). */
export const HOTEL_REGIONS: Region[] = [
  { code: 'AYT', name: 'Antalya' },
  { code: 'IST', name: 'İstanbul' },
  { code: 'BJV', name: 'Bodrum' },
  { code: 'DLM', name: 'Dalaman / Fethiye' },
  { code: 'ADB', name: 'İzmir' },
  { code: 'TZX', name: 'Trabzon' },
  { code: 'ESB', name: 'Ankara' },
];

export function airportByCode(code: string): Airport | undefined {
  return AIRPORTS.find((a) => a.code === code);
}

export function cityOf(code: string): string {
  return airportByCode(code)?.city ?? HOTEL_REGIONS.find((r) => r.code === code)?.name ?? code;
}

/**
 * Dış hat mı? Bilinmeyen kod güvenli tarafta kalır (dış hat say → pasaport iste).
 */
export function isInternationalRoute(origin: string, destination: string): boolean {
  const a = airportByCode(origin);
  const b = airportByCode(destination);
  if (!a || !b) return true;
  return !(a.countryCode === 'TR' && b.countryCode === 'TR');
}
