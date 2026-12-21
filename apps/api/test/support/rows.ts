import type { BookingRow } from '../../src/modules/store/store.types';

/** Depo testleri için asgari geçerli rezervasyon satırı. */
export function bookingRow(id: string): BookingRow {
  const now = new Date('2026-12-18T09:00:00Z');
  return {
    id,
    userId: null,
    guestTokenHash: 'h'.repeat(64),
    productType: 'FLIGHT',
    offerId: 'fo_x',
    providerId: 'p',
    providerName: 'P',
    providerIsMock: true,
    providerOfferRef: 'r',
    status: 'DRAFT',
    paymentStatus: 'NONE',
    paymentFlow: 'AUTHORIZE_THEN_CAPTURE',
    totalMinor: 100,
    currency: 'TRY',
    previousTotalMinor: null,
    priceChangedAt: null,
    priceVerifiedAt: null,
    priceAcceptedAt: null,
    holdId: null,
    holdExpiresAt: null,
    providerBookingRef: null,
    providerReference: null,
    providerTotalMinor: null,
    providerCurrency: null,
    bookAttemptedAt: null,
    pollCount: 0,
    summary: 's',
    piiCipher: 'c',
    piiKeyVersion: 1,
    contactEmailHash: null,
    contactEmailHashVersion: null,
    expiresAt: null,
    version: 0,
    createdAt: now,
    updatedAt: now,
  };
}
