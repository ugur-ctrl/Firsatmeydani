/**
 * Sunucusuz test sürümünün kurgusal kataloğu. Havalimanı/şehir adları gerçektir; taşıyıcılar, tesisler ve
 * fiyatlar UYDURMADIR ('0' ile başlayan taşıyıcı kodları IATA'da atanmamıştır). Dizilerin SIRASI teklif
 * kimliğine kodlanır (mockCatalogApi.ts): yeni kayıtlar yalnız sona eklenir.
 */
import type { Board, FlightResult } from '@firsatmeydani/api-client';

export type Zone = 'TR' | 'EU' | 'AE';

/** Kod → [enlem, boylam, saat dilimi, IANA adı] */
export const PLACES: Record<string, [number, number, Zone, string]> = {
  IST: [41.28, 28.75, 'TR', 'Europe/Istanbul'],
  SAW: [40.9, 29.31, 'TR', 'Europe/Istanbul'],
  ESB: [40.13, 33.0, 'TR', 'Europe/Istanbul'],
  ADB: [38.29, 27.16, 'TR', 'Europe/Istanbul'],
  AYT: [36.9, 30.8, 'TR', 'Europe/Istanbul'],
  DLM: [36.71, 28.79, 'TR', 'Europe/Istanbul'],
  BJV: [37.25, 27.66, 'TR', 'Europe/Istanbul'],
  TZX: [41.0, 39.79, 'TR', 'Europe/Istanbul'],
  BER: [52.37, 13.5, 'EU', 'Europe/Berlin'],
  AMS: [52.31, 4.77, 'EU', 'Europe/Amsterdam'],
  CDG: [49.01, 2.55, 'EU', 'Europe/Paris'],
  DXB: [25.25, 55.37, 'AE', 'Asia/Dubai'],
};
export const PLACE_CODES = Object.keys(PLACES);

export interface Carrier {
  code: string;
  name: string;
  hub: 'IST' | 'SAW';
  business: boolean;
  /** Uçmadığı noktalar */
  excludes: string[];
}

export const CARRIERS: Carrier[] = [
  {
    code: '0M',
    name: 'Mavi Martı Hava Yolları (Test)',
    hub: 'IST',
    business: true,
    excludes: ['SAW'],
  },
  {
    code: '0K',
    name: 'Kızılkanat Hava (Test)',
    hub: 'SAW',
    business: true,
    excludes: ['IST', 'CDG', 'DXB'],
  },
  {
    code: '0Y',
    name: 'Yakamoz Air (Test)',
    hub: 'IST',
    business: false,
    excludes: ['SAW', 'CDG', 'DXB', 'DLM'],
  },
];

/** Kalkış aralıkları (gün içi dakika) */
export const SLOTS: [number, number][] = [
  [360, 570],
  [660, 870],
  [1020, 1290],
];

type Fare = FlightResult['fare'];
export const FARES: (Fare & { multiplier: number })[] = [
  {
    cabin: 'ECONOMY',
    fareFamily: 'Ekonomi Hafif',
    baggage: { checked: null, cabin: { pieces: 1, weightKg: 8 } },
    refundability: 'NON_REFUNDABLE',
    refundPenaltyPercent: null,
    changeable: false,
    changePenaltyPercent: null,
    multiplier: 1,
  },
  {
    cabin: 'ECONOMY',
    fareFamily: 'Ekonomi Standart',
    baggage: { checked: { pieces: 1, weightKg: 20 }, cabin: { pieces: 1, weightKg: 8 } },
    refundability: 'PARTIALLY_REFUNDABLE',
    refundPenaltyPercent: 40,
    changeable: true,
    changePenaltyPercent: 15,
    multiplier: 1.28,
  },
  {
    cabin: 'ECONOMY',
    fareFamily: 'Ekonomi Esnek',
    baggage: { checked: { pieces: 1, weightKg: 25 }, cabin: { pieces: 1, weightKg: 8 } },
    refundability: 'REFUNDABLE',
    refundPenaltyPercent: 0,
    changeable: true,
    changePenaltyPercent: 0,
    multiplier: 1.75,
  },
  {
    cabin: 'BUSINESS',
    fareFamily: 'Business',
    baggage: { checked: { pieces: 2, weightKg: 32 }, cabin: { pieces: 2, weightKg: 8 } },
    refundability: 'REFUNDABLE',
    refundPenaltyPercent: 0,
    changeable: true,
    changePenaltyPercent: 0,
    multiplier: 3.4,
  },
];

export const BOARDS: { board: Board; label: string; multiplier: number }[] = [
  { board: 'ROOM_ONLY', label: 'Yalnız oda', multiplier: 1 },
  { board: 'BED_AND_BREAKFAST', label: 'Oda + kahvaltı', multiplier: 1.12 },
  { board: 'HALF_BOARD', label: 'Yarım pansiyon', multiplier: 1.3 },
  { board: 'ALL_INCLUSIVE', label: 'Her şey dahil', multiplier: 1.7 },
];

export interface Hotel {
  id: string;
  name: string;
  region: string;
  city: string;
  stars: number;
  amenities: string[];
  lat: number;
  lon: number;
  coastal: boolean;
  boards: Board[];
  /** [kod, ad, kapasite, 2 yetişkin gecelik taban TL] */
  rooms: [string, string, number, number][];
}

const DBL = (tl: number): Hotel['rooms'][number] => ['STD_DBL', 'Standart Çift Kişilik Oda', 3, tl];
const FAM = (tl: number): Hotel['rooms'][number] => ['FAM_ROOM', 'Aile Odası', 6, tl];
const SEA = ['Havuz', 'Plaj', 'Ücretsiz Wi-Fi'];
const CITY = ['Ücretsiz Wi-Fi', '7/24 resepsiyon'];
const RB: Board[] = ['ROOM_ONLY', 'BED_AND_BREAKFAST'];
const HA: Board[] = ['HALF_BOARD', 'ALL_INCLUSIVE'];

function hotel(
  id: string,
  name: string,
  region: string,
  city: string,
  stars: number,
  [lat, lon]: [number, number],
  coastal: boolean,
  tl: number,
): Hotel {
  return {
    id: `htl_test_${id}`,
    name: `${name} (Test)`,
    region,
    city,
    stars,
    amenities: coastal ? SEA : CITY,
    lat,
    lon,
    coastal,
    boards: coastal ? HA : RB,
    rooms: [DBL(tl), FAM(Math.round(tl * 1.5))],
  };
}

export const HOTELS: Hotel[] = [
  hotel('ayt1', 'Turunç Kumsal Resort', 'AYT', 'Antalya', 5, [36.85, 30.85], true, 4200),
  hotel('ayt2', 'Çamlık Koy Otel', 'AYT', 'Antalya', 4, [36.6, 30.56], true, 2600),
  hotel('ayt3', 'Eski Liman Konağı', 'AYT', 'Antalya', 3, [36.88, 30.7], false, 1700),
  hotel('ist1', 'Yedi Tepe Konak', 'IST', 'İstanbul', 4, [41.0, 28.97], false, 3100),
  hotel('ist2', 'Boğaz Feneri Suites', 'IST', 'İstanbul', 5, [41.04, 29.0], false, 5200),
  hotel('ist3', 'Vapur İskelesi Pansiyon', 'IST', 'İstanbul', 3, [40.99, 29.02], false, 1500),
  hotel('bjv1', 'Mavi Pencere Beach', 'BJV', 'Bodrum', 4, [37.03, 27.4], true, 3300),
  hotel('bjv2', 'Begonvil Taş Evler', 'BJV', 'Bodrum', 5, [37.1, 27.29], true, 6100),
  hotel('dlm1', 'Çam ve Deniz Resort', 'DLM', 'Fethiye', 4, [36.66, 29.12], true, 3000),
  hotel('dlm2', 'Kaya Altı Butik', 'DLM', 'Fethiye', 3, [36.62, 29.11], false, 1600),
  hotel('adb1', 'Körfez Işıkları Otel', 'ADB', 'İzmir', 4, [38.42, 27.14], false, 2400),
  hotel('adb2', 'Yel Değirmeni Otel', 'ADB', 'Çeşme', 4, [38.32, 26.3], true, 3500),
  hotel('tzx1', 'Yayla Bulutu Otel', 'TZX', 'Trabzon', 4, [41.0, 39.72], false, 1900),
  hotel('tzx2', 'Çay Bahçesi Pansiyon', 'TZX', 'Trabzon', 3, [40.98, 39.7], false, 1200),
  hotel('esb1', 'Bozkır İş Oteli', 'ESB', 'Ankara', 4, [39.92, 32.85], false, 2300),
  hotel('esb2', 'Kale Eteği Konağı', 'ESB', 'Ankara', 3, [39.94, 32.86], false, 1400),
];
