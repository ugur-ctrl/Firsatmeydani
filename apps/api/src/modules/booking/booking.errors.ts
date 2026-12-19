import { ProblemException } from '../../common/problem';
import type { BookingStatus } from '../store/store.types';

export const bookingNotFound = () =>
  new ProblemException(404, 'BOOKING_NOT_FOUND', 'Rezervasyon bulunamadı');

export const invalidState = (status: BookingStatus, detail?: string) =>
  new ProblemException(
    409,
    'INVALID_BOOKING_STATE',
    'Rezervasyon bu işlem için uygun durumda değil',
    detail ?? `Rezervasyonun güncel durumu: ${status}.`,
    { bookingStatus: status },
  );

export const bookingExpired = () =>
  new ProblemException(
    409,
    'BOOKING_EXPIRED',
    'Ödeme süresi doldu',
    'Rezervasyon düştü; lütfen yeniden arama yapın.',
    { bookingStatus: 'EXPIRED' },
  );

export const priceChangedAgain = (currentTotalMinor: number, currency: string) =>
  new ProblemException(
    409,
    'PRICE_CHANGED_AGAIN',
    'Fiyat yeniden değişti',
    'Onayladığınız tutar güncel tutarla eşleşmiyor; lütfen yeni tutarı kontrol edip tekrar onaylayın.',
    { currentTotal: { amountMinor: currentTotalMinor, currency } },
  );

export const soldOut = () =>
  new ProblemException(
    409,
    'OFFER_SOLD_OUT',
    'Teklif tükendi',
    'Seçtiğiniz teklif sağlayıcıda artık satılamıyor; lütfen başka bir seçenek arayın.',
  );

export const providerUnavailable = () =>
  new ProblemException(
    503,
    'PROVIDER_UNAVAILABLE',
    'Sağlayıcıya şu anda ulaşılamıyor',
    'Fiyat teyit edilemedi; lütfen biraz sonra tekrar deneyin.',
  );

export const idempotencyReused = () =>
  new ProblemException(
    422,
    'IDEMPOTENCY_KEY_REUSED',
    'Idempotency-Key başka bir istekte kullanılmış',
    'Aynı anahtar farklı bir istek gövdesiyle gönderildi; yeni bir istek için yeni anahtar üretin.',
  );

export const idempotencyInProgress = () =>
  new ProblemException(
    409,
    'IDEMPOTENCY_KEY_IN_PROGRESS',
    'Aynı istek hâlâ işleniyor',
    'Lütfen kısa bir süre sonra aynı anahtarla tekrar deneyin.',
  );
