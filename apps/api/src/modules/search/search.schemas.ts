import { z } from 'zod';
import { addDays } from '../../common/time';
import { AIRPORTS, HOTEL_REGIONS } from '../provider-adapters/mock/reference-data';

const iata = z.string().regex(/^[A-Z]{3}$/, 'Üç büyük harfli IATA kodu olmalı');

export const MAX_SEATED_PASSENGERS = 9;
export const FLIGHT_SEARCH_HORIZON_DAYS = 330;
export const HOTEL_SEARCH_HORIZON_DAYS = 365;
export const MAX_NIGHTS = 30;

/**
 * Uçuş arama isteği. Tarih kuralları Türkiye saatine (Europe/Istanbul) göre "bugün" ile
 * değerlendirilir; bu yüzden şema her istekte güncel günle kurulur.
 */
export function flightSearchSchema(today: string) {
  return z
    .object({
      origin: iata,
      destination: iata,
      departureDate: z.iso.date(),
      cabin: z.enum(['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS']).default('ECONOMY'),
      passengers: z
        .object({
          adults: z.int().min(1).max(MAX_SEATED_PASSENGERS),
          children: z
            .int()
            .min(0)
            .max(MAX_SEATED_PASSENGERS - 1)
            .default(0),
          infants: z.int().min(0).max(MAX_SEATED_PASSENGERS).default(0),
        })
        .strict(),
      sort: z.enum(['PRICE', 'DURATION', 'DEPARTURE']).default('PRICE'),
      limit: z.int().min(1).max(100).default(50),
    })
    .strict()
    .superRefine((v, ctx) => {
      if (!AIRPORTS[v.origin]) {
        ctx.addIssue({
          code: 'custom',
          path: ['origin'],
          message: 'Bilinmeyen havalimanı (mock katalogda yok)',
        });
      }
      if (!AIRPORTS[v.destination]) {
        ctx.addIssue({
          code: 'custom',
          path: ['destination'],
          message: 'Bilinmeyen havalimanı (mock katalogda yok)',
        });
      }
      if (v.origin === v.destination) {
        ctx.addIssue({
          code: 'custom',
          path: ['destination'],
          message: 'Kalkış ve varış havalimanı aynı olamaz',
        });
      }
      const p = v.passengers;
      if (p.adults + p.children > MAX_SEATED_PASSENGERS) {
        ctx.addIssue({
          code: 'custom',
          path: ['passengers'],
          message: `Koltuklu yolcu (yetişkin + çocuk) toplamı en fazla ${MAX_SEATED_PASSENGERS} olabilir`,
        });
      }
      if (p.infants > p.adults) {
        ctx.addIssue({
          code: 'custom',
          path: ['passengers', 'infants'],
          message:
            'Her bebek (0–1 yaş) kucakta bir yetişkinle seyahat eder; bebek sayısı yetişkin sayısını aşamaz',
        });
      }
      if (v.departureDate < today) {
        ctx.addIssue({
          code: 'custom',
          path: ['departureDate'],
          message: 'Kalkış tarihi geçmişte olamaz (Türkiye saati)',
        });
      }
      if (v.departureDate > addDays(today, FLIGHT_SEARCH_HORIZON_DAYS)) {
        ctx.addIssue({
          code: 'custom',
          path: ['departureDate'],
          message: `En fazla ${FLIGHT_SEARCH_HORIZON_DAYS} gün sonrası için arama yapılabilir`,
        });
      }
    });
}

export type FlightSearchRequest = z.infer<ReturnType<typeof flightSearchSchema>>;

export function hotelSearchSchema(today: string) {
  return z
    .object({
      regionCode: iata,
      checkIn: z.iso.date(),
      checkOut: z.iso.date(),
      occupancy: z
        .object({
          adults: z.int().min(1).max(4),
          childAges: z.array(z.int().min(0).max(17)).max(4).default([]),
        })
        .strict(),
      sort: z.enum(['PRICE', 'STARS']).default('PRICE'),
      limit: z.int().min(1).max(50).default(20),
    })
    .strict()
    .superRefine((v, ctx) => {
      if (!HOTEL_REGIONS[v.regionCode]) {
        ctx.addIssue({
          code: 'custom',
          path: ['regionCode'],
          message: 'Bilinmeyen bölge (mock katalogda yok)',
        });
      }
      if (v.checkIn < today) {
        ctx.addIssue({
          code: 'custom',
          path: ['checkIn'],
          message: 'Giriş tarihi geçmişte olamaz (Türkiye saati)',
        });
      }
      if (v.checkIn > addDays(today, HOTEL_SEARCH_HORIZON_DAYS)) {
        ctx.addIssue({
          code: 'custom',
          path: ['checkIn'],
          message: `En fazla ${HOTEL_SEARCH_HORIZON_DAYS} gün sonrası aranabilir`,
        });
      }
      if (v.checkOut <= v.checkIn) {
        ctx.addIssue({
          code: 'custom',
          path: ['checkOut'],
          message: 'Çıkış tarihi giriş tarihinden sonra olmalı',
        });
      } else if (v.checkOut > addDays(v.checkIn, MAX_NIGHTS)) {
        ctx.addIssue({
          code: 'custom',
          path: ['checkOut'],
          message: `Konaklama en fazla ${MAX_NIGHTS} gece olabilir`,
        });
      }
      const infants = v.occupancy.childAges.filter((a) => a < 2).length;
      if (infants > v.occupancy.adults) {
        ctx.addIssue({
          code: 'custom',
          path: ['occupancy', 'childAges'],
          message: 'Bebek (0–1 yaş) sayısı yetişkin sayısını aşamaz',
        });
      }
    });
}

export type HotelSearchRequest = z.infer<ReturnType<typeof hotelSearchSchema>>;

export const dealsQuerySchema = z
  .object({
    type: z.enum(['FLIGHT', 'HOTEL']).optional(),
    origin: iata.optional(),
    region: iata.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const offerIdSchema = z.string().regex(/^(fo|ro)_[0-9a-f]{32}$/);
