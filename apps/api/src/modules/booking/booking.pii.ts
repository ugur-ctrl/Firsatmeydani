import type { GuestInput, TravellerInput } from './booking.schemas';

/** Rezervasyonun şifreli PII bloğu (Booking.piiCipher, AAD = `booking:<id>`). */
export interface BookingPii {
  contact: { email: string; phone: string };
  travellers?: TravellerInput[];
  guests?: GuestInput[];
}
