import type { BookingRow, BookingTransitionRow } from '../store/store.types';
import { CONFIRMED_STATES } from './state-machine';

const PRE_PAYMENT = new Set(['PRICE_CHANGED', 'AWAITING_PAYMENT', 'PAYMENT_FAILED']);

/** Sözleşmedeki `Booking` şeması. Sağlayıcı teklif referansı, hold kimliği ve PII dışarı verilmez. */
export function presentBooking(
  b: BookingRow,
  transitions: BookingTransitionRow[],
  extra: { guestAccessToken?: string } = {},
) {
  const isConfirmed = CONFIRMED_STATES.has(b.status) && !!b.providerReference;
  return {
    id: b.id,
    productType: b.productType,
    offerId: b.offerId,
    status: b.status,
    isConfirmed,
    providerReference: b.providerReference,
    provider: { id: b.providerId, name: b.providerName, mock: b.providerIsMock },
    total: { amountMinor: b.totalMinor, currency: b.currency },
    priceChange:
      b.previousTotalMinor !== null && b.priceChangedAt
        ? {
            previousTotal: { amountMinor: b.previousTotalMinor, currency: b.currency },
            newTotal: { amountMinor: b.totalMinor, currency: b.currency },
            detectedAt: b.priceChangedAt.toISOString(),
            // Yeni fiyatın onayı için son an (rezervasyon bu andan sonra düşer).
            ...(b.status === 'PRICE_CHANGED' && b.expiresAt
              ? { expiresAt: b.expiresAt.toISOString() }
              : {}),
          }
        : null,
    ...(b.priceVerifiedAt ? { priceVerifiedAt: b.priceVerifiedAt.toISOString() } : {}),
    paymentStatus: b.paymentStatus,
    paymentFlow: b.paymentFlow,
    summary: b.summary,
    timeline: transitions.map((t) => ({
      status: t.toStatus,
      at: t.at.toISOString(),
      ...(t.note ? { note: t.note } : {}),
    })),
    ...(extra.guestAccessToken ? { guestAccessToken: extra.guestAccessToken } : {}),
    ...(b.expiresAt && PRE_PAYMENT.has(b.status) ? { expiresAt: b.expiresAt.toISOString() } : {}),
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}

export type BookingView = ReturnType<typeof presentBooking>;
