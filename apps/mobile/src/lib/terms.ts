import type { BookingStatus, FlightResult, PaymentStatus, RoomResult } from '@firsatmeydani/api-client';
import { formatDay, formatLocalTime } from './format';

export function flightRefundText(fare: FlightResult['fare']): string {
  switch (fare.refundability) {
    case 'REFUNDABLE':
      return fare.refundPenaltyPercent
        ? `İade edilebilir (tutarın %${fare.refundPenaltyPercent} kadarı kesilir)`
        : 'İade edilebilir (kesintisiz)';
    case 'PARTIALLY_REFUNDABLE':
      return `Kısmi iade (tutarın %${fare.refundPenaltyPercent ?? '?'} kadarı kesilir)`;
    case 'NON_REFUNDABLE':
      return 'İade edilemez';
  }
}

export function flightChangeText(fare: FlightResult['fare']): string {
  if (!fare.changeable) return 'Değişiklik yapılamaz';
  return fare.changePenaltyPercent
    ? `Değişiklik yapılabilir (tutarın %${fare.changePenaltyPercent} kadarı kesilir, fark ücreti ayrıca)`
    : 'Değişiklik yapılabilir (kesintisiz, fark ücreti ayrıca)';
}

export function baggageText(fare: FlightResult['fare']): string {
  const c = fare.baggage.checked;
  const checked =
    c && (c.pieces > 0 || c.weightKg > 0)
      ? `Kayıtlı bagaj ${c.pieces > 1 ? `${c.pieces} × ` : ''}${c.weightKg} kg`
      : 'Kayıtlı bagaj yok';
  const cab = fare.baggage.cabin;
  return `${checked} · Kabin ${cab.pieces > 1 ? `${cab.pieces} × ` : ''}${cab.weightKg} kg`;
}

export function hotelCancellationText(c: RoomResult['cancellation']): string {
  if (c.refundability === 'NON_REFUNDABLE') return 'İade edilemez (iptalde ücret iadesi yok)';
  if (c.freeCancellationUntilLocal) {
    const until = `${formatDay(c.freeCancellationUntilLocal)} ${formatLocalTime(c.freeCancellationUntilLocal)}`;
    return c.penaltyPercent
      ? `${until} (TR saati) tarihine kadar ücretsiz iptal; sonrasında tutarın %${c.penaltyPercent} kadarı kesilir`
      : `${until} (TR saati) tarihine kadar ücretsiz iptal`;
  }
  return c.penaltyPercent
    ? `İptalde tutarın %${c.penaltyPercent} kadarı kesilir`
    : 'Ücretsiz iptal';
}

export function stopsText(stops: number): string {
  return stops === 0 ? 'Aktarmasız' : `${stops} aktarma`;
}

export const CABIN_LABEL: Record<string, string> = {
  ECONOMY: 'Ekonomi',
  PREMIUM_ECONOMY: 'Premium ekonomi',
  BUSINESS: 'Business',
};

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  DRAFT: 'Taslak',
  REPRICING: 'Fiyat teyit ediliyor',
  PRICE_CHANGED: 'Fiyat değişti — onayınız bekleniyor',
  AWAITING_PAYMENT: 'Ödeme bekleniyor',
  PAYMENT_AUTHORIZED: 'Ödeme alındı (provizyon)',
  BOOKING_PENDING: 'Sağlayıcı onayı bekleniyor',
  CONFIRMED: 'Sağlayıcı onayladı',
  CAPTURED: 'Tahsilat tamamlandı',
  FULFILLED: 'Bilet/voucher düzenlendi',
  PAYMENT_FAILED: 'Ödeme başarısız',
  BOOKING_FAILED: 'Rezervasyon yapılamadı',
  VOID_OR_REFUND_PENDING: 'İade/iptal işleniyor',
  REFUNDED: 'İade edildi',
  REQUIRES_MANUAL_REVIEW: 'Manuel inceleme',
  FAILED: 'Başarısız',
  EXPIRED: 'Süresi doldu',
  CANCELLATION_REQUESTED: 'İptal/değişiklik talebi alındı',
  CANCELLED: 'İptal edildi',
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  NONE: 'Ödeme yapılmadı',
  PENDING: 'Ödeme sayfası açıldı',
  AUTHORIZED: 'Provizyon alındı',
  CAPTURED: 'Tahsil edildi',
  VOIDED: 'Provizyon iptal edildi',
  REFUND_PENDING: 'İade işleniyor',
  REFUNDED: 'İade edildi',
  PARTIALLY_REFUNDED: 'Kısmen iade edildi',
  FAILED: 'Başarısız',
};

/** Ara durumlar: ekran bu durumlarda rezervasyonu düzenli aralıkla yeniden sorgular. */
export const POLLING_STATUSES: BookingStatus[] = [
  'DRAFT',
  'REPRICING',
  'PAYMENT_AUTHORIZED',
  'BOOKING_PENDING',
  'CONFIRMED',
  'VOID_OR_REFUND_PENDING',
  'AWAITING_PAYMENT',
];
