import { z } from 'zod';
import { phoneSchema } from '../identity/auth.schemas';

const isoDate = z.iso.date({ error: 'Tarih YYYY-AA-GG biçiminde olmalı.' });
const name = z.string().trim().min(1).max(60);

/** T.C. kimlik numarası algoritma kontrolü (11 hane, ilk hane 0 olamaz, 10. ve 11. hane sağlaması). */
export function isValidTckn(v: string): boolean {
  if (!/^[1-9][0-9]{10}$/.test(v)) return false;
  const d = v.split('').map(Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8];
  const even = d[1] + d[3] + d[5] + d[7];
  const d10 = (((odd * 7 - even) % 10) + 10) % 10;
  const d11 = d.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
  return d[9] === d10 && d[10] === d11;
}

export const travellerSchema = z.strictObject({
  type: z.enum(['ADT', 'CHD', 'INF']),
  firstName: name,
  lastName: name,
  birthDate: isoDate,
  gender: z.enum(['F', 'M', 'X']).optional(),
  nationality: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional(),
  nationalId: z
    .string()
    .regex(/^[1-9][0-9]{10}$/)
    .refine(isValidTckn, { error: 'T.C. kimlik numarası geçersiz.' })
    .optional(),
  passport: z
    .strictObject({
      number: z.string().trim().min(5).max(20),
      expiryDate: isoDate,
      issuingCountry: z.string().regex(/^[A-Z]{2}$/),
    })
    .optional(),
});

export const guestSchema = z
  .strictObject({
    type: z.enum(['ADULT', 'CHILD']),
    firstName: name,
    lastName: name,
    age: z.number().int().min(0).max(17).optional(),
  })
  .refine((g) => g.type !== 'CHILD' || g.age !== undefined, {
    error: 'Çocuk misafir için yaş zorunlu.',
    path: ['age'],
  });

export const createBookingSchema = z.strictObject({
  offerId: z.string().regex(/^(fo|ro)_[0-9a-f]{32}$/, { error: 'Geçersiz teklif kimliği.' }),
  travellers: z.array(travellerSchema).min(1).max(9).optional(),
  guests: z.array(guestSchema).min(1).max(9).optional(),
  contact: z.strictObject({ email: z.email().max(254), phone: phoneSchema }),
});

export const moneySchema = z.strictObject({
  amountMinor: z.number().int().min(0),
  currency: z.string().regex(/^[A-Z]{3}$/),
});

export const acceptPriceSchema = z.strictObject({ acceptedTotal: moneySchema });

export const paymentSessionSchema = z.strictObject({
  returnUrl: z.url({ error: 'Geçerli bir dönüş adresi girin.' }).max(2048),
});

export const cancellationSchema = z.strictObject({
  type: z.enum(['CANCEL', 'CHANGE']),
  reason: z.enum(['PLAN_CHANGED', 'HEALTH', 'PRICE', 'PROVIDER_CHANGE', 'OTHER']),
  note: z.string().max(1000).optional(),
});

export const bookingIdSchema = z.string().regex(/^bk_[0-9A-Za-z]{10,40}$/);
export const idempotencyKeySchema = z.uuid({ error: 'Idempotency-Key bir UUID olmalı.' });

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type TravellerInput = z.infer<typeof travellerSchema>;
export type GuestInput = z.infer<typeof guestSchema>;
export type CancellationInput = z.infer<typeof cancellationSchema>;
