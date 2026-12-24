/**
 * MOCK referans verisi. Havalimanı IATA kodları ve şehir adları gerçektir; taşıyıcılar, tesisler,
 * tarifeler, fiyat ve vergi modelleri KURGUSALDIR. Gerçek havayolu/otel markası kullanılmaz.
 * Taşıyıcı kodları ('0' ile başlar) bilinçli olarak IATA'da atanmamış biçimdedir.
 */
import type { BoardType } from '../adapter.types';

export interface Airport {
  code: string;
  city: string;
  name: string;
  countryCode: string;
  timezone: string;
  lat: number;
  lon: number;
}

export const AIRPORTS: Record<string, Airport> = {
  IST: {
    code: 'IST',
    city: 'İstanbul',
    name: 'İstanbul Havalimanı',
    countryCode: 'TR',
    timezone: 'Europe/Istanbul',
    lat: 41.2753,
    lon: 28.7519,
  },
  SAW: {
    code: 'SAW',
    city: 'İstanbul',
    name: 'Sabiha Gökçen Havalimanı',
    countryCode: 'TR',
    timezone: 'Europe/Istanbul',
    lat: 40.8986,
    lon: 29.3092,
  },
  ESB: {
    code: 'ESB',
    city: 'Ankara',
    name: 'Esenboğa Havalimanı',
    countryCode: 'TR',
    timezone: 'Europe/Istanbul',
    lat: 40.1281,
    lon: 32.9951,
  },
  ADB: {
    code: 'ADB',
    city: 'İzmir',
    name: 'Adnan Menderes Havalimanı',
    countryCode: 'TR',
    timezone: 'Europe/Istanbul',
    lat: 38.2924,
    lon: 27.157,
  },
  AYT: {
    code: 'AYT',
    city: 'Antalya',
    name: 'Antalya Havalimanı',
    countryCode: 'TR',
    timezone: 'Europe/Istanbul',
    lat: 36.8987,
    lon: 30.8005,
  },
  DLM: {
    code: 'DLM',
    city: 'Dalaman',
    name: 'Dalaman Havalimanı',
    countryCode: 'TR',
    timezone: 'Europe/Istanbul',
    lat: 36.7131,
    lon: 28.7925,
  },
  BJV: {
    code: 'BJV',
    city: 'Bodrum',
    name: 'Milas-Bodrum Havalimanı',
    countryCode: 'TR',
    timezone: 'Europe/Istanbul',
    lat: 37.2506,
    lon: 27.6643,
  },
  TZX: {
    code: 'TZX',
    city: 'Trabzon',
    name: 'Trabzon Havalimanı',
    countryCode: 'TR',
    timezone: 'Europe/Istanbul',
    lat: 40.9951,
    lon: 39.7897,
  },
  BER: {
    code: 'BER',
    city: 'Berlin',
    name: 'Berlin Brandenburg Havalimanı',
    countryCode: 'DE',
    timezone: 'Europe/Berlin',
    lat: 52.3667,
    lon: 13.5033,
  },
  AMS: {
    code: 'AMS',
    city: 'Amsterdam',
    name: 'Amsterdam Schiphol Havalimanı',
    countryCode: 'NL',
    timezone: 'Europe/Amsterdam',
    lat: 52.3105,
    lon: 4.7683,
  },
  CDG: {
    code: 'CDG',
    city: 'Paris',
    name: 'Paris Charles de Gaulle Havalimanı',
    countryCode: 'FR',
    timezone: 'Europe/Paris',
    lat: 49.0097,
    lon: 2.5479,
  },
  DXB: {
    code: 'DXB',
    city: 'Dubai',
    name: 'Dubai Uluslararası Havalimanı',
    countryCode: 'AE',
    timezone: 'Asia/Dubai',
    lat: 25.2532,
    lon: 55.3657,
  },
};

const TR = ['IST', 'SAW', 'ESB', 'ADB', 'AYT', 'DLM', 'BJV', 'TZX'];
const INTL = ['BER', 'AMS', 'CDG', 'DXB'];

export function isDomestic(a: string, b: string): boolean {
  return AIRPORTS[a]?.countryCode === 'TR' && AIRPORTS[b]?.countryCode === 'TR';
}

export interface Carrier {
  code: string;
  name: string;
  hub: string | null;
  offersBusiness: boolean;
  /** Bu taşıyıcının direkt uçtuğu (çift yönlü) hatlar. */
  routes: [string, string][];
  /** Gece yarısı sonrası kalkışlı sefer (saat dilimi testleri için). */
  redEye: boolean;
}

function hubRoutes(hub: string, to: string[]): [string, string][] {
  return to.filter((x) => x !== hub).map((x) => [hub, x] as [string, string]);
}

export const CARRIERS: Record<string, Carrier> = {
  '0M': {
    code: '0M',
    name: 'Mavi Martı Hava Yolları (Test)',
    hub: 'IST',
    offersBusiness: true,
    routes: hubRoutes('IST', [...TR.filter((x) => x !== 'SAW'), ...INTL]),
    redEye: false,
  },
  '0K': {
    code: '0K',
    name: 'Kızılkanat Hava (Test)',
    hub: 'SAW',
    offersBusiness: true,
    routes: hubRoutes('SAW', [...TR.filter((x) => x !== 'IST'), 'BER', 'AMS']),
    redEye: false,
  },
  '0Y': {
    code: '0Y',
    name: 'Yakamoz Air (Test)',
    hub: null,
    offersBusiness: false,
    routes: [
      ['IST', 'AYT'],
      ['IST', 'ADB'],
      ['IST', 'ESB'],
      ['SAW', 'AYT'],
      ['SAW', 'TZX'],
      ['SAW', 'ESB'],
      ['ESB', 'AYT'],
      ['ESB', 'ADB'],
      ['AYT', 'BER'],
      ['AYT', 'AMS'],
      ['ADB', 'BER'],
    ],
    redEye: true,
  },
};

export type FareBrand = 'LIGHT' | 'STANDARD' | 'FLEX' | 'BUSINESS';

export interface FareBrandDef {
  brand: FareBrand;
  family: string;
  cabin: 'ECONOMY' | 'BUSINESS';
  multiplier: number;
  checked: { pieces: number; weightKg: number } | null;
  cabinBag: { pieces: number; weightKg: number };
  refundability: 'REFUNDABLE' | 'PARTIALLY_REFUNDABLE' | 'NON_REFUNDABLE';
  refundPenaltyPercent: number | null;
  changeable: boolean;
  changePenaltyPercent: number | null;
}

export const FARE_BRANDS: Record<FareBrand, FareBrandDef> = {
  LIGHT: {
    brand: 'LIGHT',
    family: 'Ekonomi Hafif',
    cabin: 'ECONOMY',
    multiplier: 1,
    checked: null,
    cabinBag: { pieces: 1, weightKg: 8 },
    refundability: 'NON_REFUNDABLE',
    refundPenaltyPercent: null,
    changeable: false,
    changePenaltyPercent: null,
  },
  STANDARD: {
    brand: 'STANDARD',
    family: 'Ekonomi Standart',
    cabin: 'ECONOMY',
    multiplier: 1.28,
    checked: { pieces: 1, weightKg: 20 },
    cabinBag: { pieces: 1, weightKg: 8 },
    refundability: 'PARTIALLY_REFUNDABLE',
    refundPenaltyPercent: 40,
    changeable: true,
    changePenaltyPercent: 15,
  },
  FLEX: {
    brand: 'FLEX',
    family: 'Ekonomi Esnek',
    cabin: 'ECONOMY',
    multiplier: 1.75,
    checked: { pieces: 1, weightKg: 25 },
    cabinBag: { pieces: 1, weightKg: 8 },
    refundability: 'REFUNDABLE',
    refundPenaltyPercent: 0,
    changeable: true,
    changePenaltyPercent: 0,
  },
  BUSINESS: {
    brand: 'BUSINESS',
    family: 'Business',
    cabin: 'BUSINESS',
    multiplier: 3.4,
    checked: { pieces: 2, weightKg: 32 },
    cabinBag: { pieces: 2, weightKg: 8 },
    refundability: 'REFUNDABLE',
    refundPenaltyPercent: 0,
    changeable: true,
    changePenaltyPercent: 0,
  },
};

export interface RoomDef {
  code: string;
  name: string;
  maxOccupancy: number;
  /** 2 yetişkin, yalnız oda (RO) gecelik taban fiyat, TL. */
  nightlyTry: number;
}

export interface HotelDef {
  id: string;
  name: string;
  city: string;
  regionCode: string;
  lat: number;
  lon: number;
  stars: number;
  amenities: string[];
  boards: BoardType[];
  rooms: RoomDef[];
  coastal: boolean;
  /** Zorunlu tesis ücreti (konaklama başına, TL); yoksa 0. */
  mandatoryFeeTry: number;
  /** Sağlayıcı tesis kodları (kanonik katalog eşlemesi). */
  providerCodes: Record<string, string>;
}

export const HOTELS: HotelDef[] = [
  {
    id: 'htl_ayt_lara_01',
    name: 'Lara Kumsal Resort (Test)',
    city: 'Antalya',
    regionCode: 'AYT',
    lat: 36.8514,
    lon: 30.8517,
    stars: 5,
    coastal: true,
    mandatoryFeeTry: 150,
    amenities: ['Havuz', 'Özel plaj', 'Spa', 'Çocuk kulübü', 'Ücretsiz Wi-Fi'],
    boards: ['ALL_INCLUSIVE'],
    rooms: [
      {
        code: 'STD_DBL_LAND',
        name: 'Standart Oda, Kara Manzaralı',
        maxOccupancy: 3,
        nightlyTry: 4200,
      },
      {
        code: 'STD_DBL_SEA',
        name: 'Standart Oda, Deniz Manzaralı',
        maxOccupancy: 3,
        nightlyTry: 4900,
      },
      { code: 'FAM_SUITE', name: 'Aile Süiti', maxOccupancy: 5, nightlyTry: 7800 },
    ],
    providerCodes: { 'mock-otel-a': 'A-1001', 'mock-otel-b': 'BX-LARA' },
  },
  {
    id: 'htl_ayt_kemer_01',
    name: 'Kemer Çam Koyu Otel (Test)',
    city: 'Antalya',
    regionCode: 'AYT',
    lat: 36.6,
    lon: 30.56,
    stars: 4,
    coastal: true,
    mandatoryFeeTry: 0,
    amenities: ['Havuz', 'Plaj', 'Ücretsiz Wi-Fi'],
    boards: ['HALF_BOARD', 'ALL_INCLUSIVE'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 2600 },
      { code: 'FAM_ROOM', name: 'Aile Odası', maxOccupancy: 4, nightlyTry: 3900 },
    ],
    providerCodes: { 'mock-otel-a': 'A-1002', 'mock-otel-b': 'BX-KEMER' },
  },
  {
    id: 'htl_ayt_side_01',
    name: 'Side Antik Liman Butik (Test)',
    city: 'Antalya',
    regionCode: 'AYT',
    lat: 36.767,
    lon: 31.389,
    stars: 3,
    coastal: true,
    mandatoryFeeTry: 0,
    amenities: ['Kahvaltı salonu', 'Ücretsiz Wi-Fi'],
    boards: ['BED_AND_BREAKFAST', 'HALF_BOARD'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 2, nightlyTry: 1700 },
      { code: 'STD_TRP', name: 'Üç Kişilik Oda', maxOccupancy: 3, nightlyTry: 2100 },
    ],
    providerCodes: { 'mock-otel-a': 'A-1003' },
  },
  {
    id: 'htl_ist_sultanahmet_01',
    name: 'Sultanahmet Konak Otel (Test)',
    city: 'İstanbul',
    regionCode: 'IST',
    lat: 41.0055,
    lon: 28.9768,
    stars: 4,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Teras', 'Ücretsiz Wi-Fi', '7/24 resepsiyon'],
    boards: ['ROOM_ONLY', 'BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 2, nightlyTry: 3100 },
      { code: 'DLX_KING', name: 'Deluxe Oda, Geniş Yataklı', maxOccupancy: 3, nightlyTry: 4300 },
    ],
    providerCodes: { 'mock-otel-a': 'A-2001', 'mock-otel-b': 'BX-SULTAN' },
  },
  {
    id: 'htl_ist_beyoglu_01',
    name: 'Beyoğlu Galata Suites (Test)',
    city: 'İstanbul',
    regionCode: 'IST',
    lat: 41.0256,
    lon: 28.9744,
    stars: 5,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Spa', 'Fitness', 'Ücretsiz Wi-Fi', 'Restoran'],
    boards: ['ROOM_ONLY', 'BED_AND_BREAKFAST'],
    rooms: [
      { code: 'DLX_KING', name: 'Deluxe Oda, Geniş Yataklı', maxOccupancy: 3, nightlyTry: 5200 },
      { code: 'SUITE', name: 'Süit', maxOccupancy: 4, nightlyTry: 8700 },
    ],
    providerCodes: { 'mock-otel-a': 'A-2002', 'mock-otel-b': 'BX-GALATA' },
  },
  {
    id: 'htl_ist_kadikoy_01',
    name: 'Kadıköy Moda Pansiyon (Test)',
    city: 'İstanbul',
    regionCode: 'IST',
    lat: 40.9819,
    lon: 29.0253,
    stars: 3,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Ücretsiz Wi-Fi'],
    boards: ['ROOM_ONLY', 'BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 2, nightlyTry: 1500 },
    ],
    providerCodes: { 'mock-otel-a': 'A-2003' },
  },
  {
    id: 'htl_bjv_gumbet_01',
    name: 'Bodrum Gümbet Beach (Test)',
    city: 'Bodrum',
    regionCode: 'BJV',
    lat: 37.0326,
    lon: 27.4078,
    stars: 4,
    coastal: true,
    mandatoryFeeTry: 100,
    amenities: ['Havuz', 'Plaj', 'Ücretsiz Wi-Fi'],
    boards: ['ALL_INCLUSIVE'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 3300 },
      { code: 'FAM_ROOM', name: 'Aile Odası', maxOccupancy: 4, nightlyTry: 4800 },
    ],
    providerCodes: { 'mock-otel-a': 'A-3001' },
  },
  {
    id: 'htl_bjv_yalikavak_01',
    name: 'Yalıkavak Marina Butik (Test)',
    city: 'Bodrum',
    regionCode: 'BJV',
    lat: 37.1045,
    lon: 27.2914,
    stars: 5,
    coastal: true,
    mandatoryFeeTry: 0,
    amenities: ['Havuz', 'Marina manzarası', 'Ücretsiz Wi-Fi'],
    boards: ['BED_AND_BREAKFAST'],
    rooms: [
      { code: 'DLX_KING', name: 'Deluxe Oda, Geniş Yataklı', maxOccupancy: 2, nightlyTry: 6100 },
    ],
    providerCodes: { 'mock-otel-a': 'A-3002' },
  },
  {
    id: 'htl_dlm_oludeniz_01',
    name: 'Ölüdeniz Bungalov Evleri (Test)',
    city: 'Fethiye',
    regionCode: 'DLM',
    lat: 36.5494,
    lon: 29.1156,
    stars: 3,
    coastal: true,
    mandatoryFeeTry: 0,
    amenities: ['Bahçe', 'Ücretsiz Wi-Fi'],
    boards: ['BED_AND_BREAKFAST', 'HALF_BOARD'],
    rooms: [{ code: 'BUNGALOW', name: 'Bungalov', maxOccupancy: 3, nightlyTry: 1900 }],
    providerCodes: { 'mock-otel-a': 'A-4001' },
  },
  {
    id: 'htl_adb_alacati_01',
    name: 'Alaçatı Taş Ev Otel (Test)',
    city: 'Çeşme',
    regionCode: 'ADB',
    lat: 38.2814,
    lon: 26.3736,
    stars: 4,
    coastal: true,
    mandatoryFeeTry: 0,
    amenities: ['Avlu', 'Ücretsiz Wi-Fi'],
    boards: ['BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 2, nightlyTry: 3600 },
    ],
    providerCodes: { 'mock-otel-a': 'A-5001' },
  },
  {
    id: 'htl_adb_kordon_01',
    name: 'İzmir Kordon Otel (Test)',
    city: 'İzmir',
    regionCode: 'ADB',
    lat: 38.4339,
    lon: 27.1428,
    stars: 3,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Ücretsiz Wi-Fi'],
    boards: ['ROOM_ONLY', 'BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 1800 },
    ],
    providerCodes: { 'mock-otel-a': 'A-5002' },
  },
  {
    id: 'htl_tzx_uzungol_01',
    name: 'Uzungöl Dağ Evi (Test)',
    city: 'Trabzon',
    regionCode: 'TZX',
    lat: 40.6196,
    lon: 40.2894,
    stars: 3,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Göl manzarası', 'Ücretsiz Wi-Fi'],
    boards: ['HALF_BOARD'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 2200 },
    ],
    providerCodes: { 'mock-otel-a': 'A-6001' },
  },
  {
    id: 'htl_esb_kizilay_01',
    name: 'Ankara Kızılay İş Oteli (Test)',
    city: 'Ankara',
    regionCode: 'ESB',
    lat: 39.9208,
    lon: 32.8541,
    stars: 4,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Toplantı salonu', 'Fitness', 'Ücretsiz Wi-Fi'],
    boards: ['ROOM_ONLY', 'BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 2, nightlyTry: 2300 },
    ],
    providerCodes: { 'mock-otel-a': 'A-7001' },
  },
  {
    id: 'htl_ayt_limon_01',
    name: 'Limon Ağacı Butik Otel (Test)',
    city: 'Antalya',
    regionCode: 'AYT',
    lat: 36.884,
    lon: 30.707,
    stars: 4,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Avlu', 'Kahvaltı salonu', 'Ücretsiz Wi-Fi'],
    boards: ['BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 2450 },
      { code: 'DLX_KING', name: 'Deluxe Oda, Geniş Yataklı', maxOccupancy: 3, nightlyTry: 3300 },
    ],
    providerCodes: { 'mock-otel-a': 'A-1004' },
  },
  {
    id: 'htl_ayt_altinkum_01',
    name: 'Altın Kum Aile Kulübü (Test)',
    city: 'Side',
    regionCode: 'AYT',
    lat: 36.79,
    lon: 31.36,
    stars: 5,
    coastal: true,
    mandatoryFeeTry: 0,
    amenities: ['Özel plaj', 'Aquapark', 'Çocuk kulübü', 'Spa', 'Ücretsiz Wi-Fi'],
    boards: ['ALL_INCLUSIVE'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 3850 },
      { code: 'STD_DBL_SEA', name: 'Deniz Manzaralı Oda', maxOccupancy: 3, nightlyTry: 4800 },
      { code: 'FAM_ROOM', name: 'Aile Odası', maxOccupancy: 5, nightlyTry: 5800 },
    ],
    providerCodes: { 'mock-otel-a': 'A-1005' },
  },
  {
    id: 'htl_ist_halic_01',
    name: 'Haliç Işığı Otel (Test)',
    city: 'İstanbul',
    regionCode: 'IST',
    lat: 41.03,
    lon: 28.95,
    stars: 4,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Teras', 'Restoran', 'Ücretsiz Wi-Fi'],
    boards: ['ROOM_ONLY', 'BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 2750 },
      { code: 'DLX_KING', name: 'Deluxe Oda, Geniş Yataklı', maxOccupancy: 3, nightlyTry: 3700 },
    ],
    providerCodes: { 'mock-otel-a': 'A-2004' },
  },
  {
    id: 'htl_ist_terminal_01',
    name: 'Kuzey Terminal Otel (Test)',
    city: 'İstanbul',
    regionCode: 'IST',
    lat: 41.2,
    lon: 28.74,
    stars: 4,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Havalimanı servisi', '7/24 resepsiyon', 'Ücretsiz Wi-Fi'],
    boards: ['ROOM_ONLY', 'BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 2900 },
      { code: 'FAM_ROOM', name: 'Aile Odası', maxOccupancy: 5, nightlyTry: 4350 },
    ],
    providerCodes: { 'mock-otel-a': 'A-2005' },
  },
  {
    id: 'htl_bjv_mandalina_01',
    name: 'Mandalina Koyu Otel (Test)',
    city: 'Bodrum',
    regionCode: 'BJV',
    lat: 37.13,
    lon: 27.38,
    stars: 4,
    coastal: true,
    mandatoryFeeTry: 0,
    amenities: ['Havuz', 'Plaj', 'Bahçe', 'Ücretsiz Wi-Fi'],
    boards: ['BED_AND_BREAKFAST', 'HALF_BOARD'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 2850 },
      { code: 'STD_DBL_SEA', name: 'Deniz Manzaralı Oda', maxOccupancy: 3, nightlyTry: 3550 },
    ],
    providerCodes: { 'mock-otel-a': 'A-3003' },
  },
  {
    id: 'htl_bjv_ruzgar_01',
    name: 'Rüzgâr Gülü Pansiyon (Test)',
    city: 'Bodrum',
    regionCode: 'BJV',
    lat: 37.03,
    lon: 27.43,
    stars: 3,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Teras', 'Ücretsiz Wi-Fi'],
    boards: ['BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 1650 },
    ],
    providerCodes: { 'mock-otel-a': 'A-3004' },
  },
  {
    id: 'htl_dlm_marina_01',
    name: 'Kordon Marina Otel (Test)',
    city: 'Marmaris',
    regionCode: 'DLM',
    lat: 36.85,
    lon: 28.27,
    stars: 4,
    coastal: true,
    mandatoryFeeTry: 0,
    amenities: ['Havuz', 'Plaj', 'Ücretsiz Wi-Fi'],
    boards: ['HALF_BOARD', 'ALL_INCLUSIVE'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 2550 },
      { code: 'STD_DBL_SEA', name: 'Deniz Manzaralı Oda', maxOccupancy: 3, nightlyTry: 3200 },
    ],
    providerCodes: { 'mock-otel-a': 'A-4002' },
  },
  {
    id: 'htl_dlm_kayaalti_01',
    name: 'Kaya Altı Butik (Test)',
    city: 'Fethiye',
    regionCode: 'DLM',
    lat: 36.62,
    lon: 29.11,
    stars: 3,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Bahçe', 'Ücretsiz Wi-Fi'],
    boards: ['BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 1600 },
    ],
    providerCodes: { 'mock-otel-a': 'A-4003' },
  },
  {
    id: 'htl_adb_saat_01',
    name: 'Saat Kulesi Şehir Oteli (Test)',
    city: 'İzmir',
    regionCode: 'ADB',
    lat: 38.42,
    lon: 27.13,
    stars: 3,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['7/24 resepsiyon', 'Ücretsiz Wi-Fi'],
    boards: ['ROOM_ONLY', 'BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 1650 },
    ],
    providerCodes: { 'mock-otel-a': 'A-5003' },
  },
  {
    id: 'htl_tzx_yayla_01',
    name: 'Yayla Bulutu Otel (Test)',
    city: 'Trabzon',
    regionCode: 'TZX',
    lat: 41.0,
    lon: 39.72,
    stars: 4,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Restoran', 'Ücretsiz Wi-Fi'],
    boards: ['ROOM_ONLY', 'BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 1900 },
      { code: 'FAM_ROOM', name: 'Aile Odası', maxOccupancy: 5, nightlyTry: 2850 },
    ],
    providerCodes: { 'mock-otel-a': 'A-6002' },
  },
  {
    id: 'htl_tzx_cay_01',
    name: 'Çay Bahçesi Pansiyon (Test)',
    city: 'Trabzon',
    regionCode: 'TZX',
    lat: 40.98,
    lon: 39.7,
    stars: 3,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Bahçe', 'Ücretsiz Wi-Fi'],
    boards: ['BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 1200 },
    ],
    providerCodes: { 'mock-otel-a': 'A-6003' },
  },
  {
    id: 'htl_esb_kongre_01',
    name: 'Başkent Kongre Otel (Test)',
    city: 'Ankara',
    regionCode: 'ESB',
    lat: 39.91,
    lon: 32.81,
    stars: 5,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Toplantı salonu', 'Fitness', 'Spa', 'Ücretsiz Wi-Fi'],
    boards: ['ROOM_ONLY', 'BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 3200 },
      { code: 'DLX_KING', name: 'Deluxe Oda, Geniş Yataklı', maxOccupancy: 3, nightlyTry: 4300 },
    ],
    providerCodes: { 'mock-otel-a': 'A-7002' },
  },
  {
    id: 'htl_esb_kale_01',
    name: 'Kale Eteği Konağı (Test)',
    city: 'Ankara',
    regionCode: 'ESB',
    lat: 39.94,
    lon: 32.86,
    stars: 3,
    coastal: false,
    mandatoryFeeTry: 0,
    amenities: ['Kahvaltı salonu', 'Ücretsiz Wi-Fi'],
    boards: ['ROOM_ONLY', 'BED_AND_BREAKFAST'],
    rooms: [
      { code: 'STD_DBL', name: 'Standart Çift Kişilik Oda', maxOccupancy: 3, nightlyTry: 1400 },
    ],
    providerCodes: { 'mock-otel-a': 'A-7003' },
  },
];

export const HOTEL_REGIONS: Record<string, string> = {
  AYT: 'Antalya',
  IST: 'İstanbul',
  BJV: 'Bodrum',
  DLM: 'Dalaman / Fethiye',
  ADB: 'İzmir / Çeşme',
  TZX: 'Trabzon',
  ESB: 'Ankara',
};

export function hotelByProviderCode(providerId: string, code: string): HotelDef | undefined {
  return HOTELS.find((h) => h.providerCodes[providerId] === code);
}

export function hotelById(id: string): HotelDef | undefined {
  return HOTELS.find((h) => h.id === id);
}

export function distanceKm(a: Airport, b: Airport): number {
  const R = 6371;
  const toRad = (d: number): number => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
