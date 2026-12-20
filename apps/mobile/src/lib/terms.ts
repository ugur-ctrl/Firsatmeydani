import type {
  BookingStatus,
  FlightResult,
  PaymentStatus,
  RoomResult,
} from '@firsatmeydani/api-client';
import { tr } from '@/i18n/tr';
import { formatDay, formatLocalTime } from './format';

export function flightRefundText(fare: FlightResult['fare']): string {
  switch (fare.refundability) {
    case 'REFUNDABLE':
      return tr.terms.refundable(fare.refundPenaltyPercent);
    case 'PARTIALLY_REFUNDABLE':
      return tr.terms.partial(fare.refundPenaltyPercent);
    case 'NON_REFUNDABLE':
      return tr.terms.nonRefundable;
  }
}

export function flightChangeText(fare: FlightResult['fare']): string {
  return fare.changeable ? tr.terms.changeable(fare.changePenaltyPercent) : tr.terms.notChangeable;
}

export function baggageText(fare: FlightResult['fare']): string {
  const c = fare.baggage.checked;
  const checked =
    c && (c.pieces > 0 || c.weightKg > 0)
      ? tr.terms.checked(c.pieces, c.weightKg)
      : tr.terms.noChecked;
  const cab = fare.baggage.cabin;
  return `${checked} · ${tr.terms.cabinBag(cab.pieces, cab.weightKg)}`;
}

export function hotelCancellationText(c: RoomResult['cancellation']): string {
  if (c.refundability === 'NON_REFUNDABLE') return tr.terms.hotelNonRefundable;
  if (c.freeCancellationUntilLocal) {
    const until = `${formatDay(c.freeCancellationUntilLocal)} ${formatLocalTime(c.freeCancellationUntilLocal)}`;
    return tr.terms.freeUntil(until, c.penaltyPercent);
  }
  return c.penaltyPercent ? tr.terms.penalty(c.penaltyPercent) : tr.terms.freeCancel;
}

export function stopsText(stops: number): string {
  return stops === 0 ? tr.terms.direct : tr.terms.stops(stops);
}

export const CABIN_LABEL: Record<string, string> = tr.cabins;
export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = tr.bookingStatus.labels;
export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = tr.bookingStatus.payment;

/** Ara durumlar: ekran bu durumlarda rezervasyonu düzenli aralıkla yeniden sorgular. */
export const POLLING_STATUSES: BookingStatus[] = [
  'DRAFT',
  'REPRICING',
  'PAYMENT_AUTHORIZED',
  'BOOKING_PENDING',
  'CONFIRMED',
  'CAPTURED',
  'CANCELLATION_REQUESTED',
  'VOID_OR_REFUND_PENDING',
  'AWAITING_PAYMENT',
];

/** Ödeme öncesi iptal (sözleşme: doğrudan CANCELLED, ücret yok). */
export const PRE_PAYMENT_CANCELLABLE: BookingStatus[] = [
  'AWAITING_PAYMENT',
  'PAYMENT_FAILED',
  'PRICE_CHANGED',
];
/** Kesinleşmiş ve tahsil edilmiş rezervasyonda iptal/değişiklik talebi açılabilir. */
export const POST_CONFIRM_REQUESTABLE: BookingStatus[] = ['CAPTURED', 'FULFILLED'];

export type CancellationMode = 'beforePayment' | 'afterConfirm' | null;
export function cancellationMode(b: {
  status: BookingStatus;
  isConfirmed: boolean;
}): CancellationMode {
  if (PRE_PAYMENT_CANCELLABLE.includes(b.status)) return 'beforePayment';
  if (b.isConfirmed === true && POST_CONFIRM_REQUESTABLE.includes(b.status)) return 'afterConfirm';
  return null;
}
