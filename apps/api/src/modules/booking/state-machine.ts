import type { BookingStatus } from '../store/store.types';

/**
 * Rezervasyon durum makinesi — geçiş tablosunun TEK tanımı. Burada olmayan geçiş reddedilir
 * (`IllegalTransitionError`). Ayrıntı ve diyagram: docs/REZERVASYON_DURUM_MAKINESI.md.
 *
 * `staffOnly` geçişler yalnız yetkili personel (manuel mutabakat, Aşama 5 backoffice) tarafından yapılır.
 */
interface Edge {
  to: BookingStatus;
  staffOnly?: boolean;
}

const e = (to: BookingStatus, staffOnly = false): Edge => ({ to, staffOnly });

export const TRANSITIONS: Readonly<Record<BookingStatus, readonly Edge[]>> = {
  DRAFT: [e('REPRICING'), e('FAILED')],
  REPRICING: [e('AWAITING_PAYMENT'), e('PRICE_CHANGED'), e('FAILED')],
  PRICE_CHANGED: [e('AWAITING_PAYMENT'), e('REPRICING'), e('EXPIRED'), e('CANCELLED')],
  AWAITING_PAYMENT: [
    e('PAYMENT_AUTHORIZED'),
    // Provizyonsuz akış (CAPTURE_THEN_COMPENSATE): tahsilat sonrası doğrudan sağlayıcı rezervasyonu.
    e('BOOKING_PENDING'),
    e('PAYMENT_FAILED'),
    e('REPRICING'),
    e('EXPIRED'),
    e('CANCELLED'),
  ],
  PAYMENT_FAILED: [
    e('AWAITING_PAYMENT'),
    e('PAYMENT_AUTHORIZED'),
    e('BOOKING_PENDING'),
    e('EXPIRED'),
    e('CANCELLED'),
  ],
  PAYMENT_AUTHORIZED: [
    e('BOOKING_PENDING'),
    e('VOID_OR_REFUND_PENDING'),
    e('REQUIRES_MANUAL_REVIEW'),
  ],
  BOOKING_PENDING: [e('CONFIRMED'), e('BOOKING_FAILED'), e('REQUIRES_MANUAL_REVIEW')],
  CONFIRMED: [e('CAPTURED'), e('REQUIRES_MANUAL_REVIEW')],
  CAPTURED: [e('FULFILLED'), e('CANCELLATION_REQUESTED'), e('REQUIRES_MANUAL_REVIEW')],
  FULFILLED: [e('CANCELLATION_REQUESTED'), e('REQUIRES_MANUAL_REVIEW')],
  BOOKING_FAILED: [e('VOID_OR_REFUND_PENDING'), e('REQUIRES_MANUAL_REVIEW')],
  VOID_OR_REFUND_PENDING: [e('REFUNDED'), e('REQUIRES_MANUAL_REVIEW')],
  CANCELLATION_REQUESTED: [
    e('VOID_OR_REFUND_PENDING'),
    e('CANCELLED'),
    // Sağlayıcı iptali reddederse önceki kesin duruma dönülür.
    e('CAPTURED'),
    e('FULFILLED'),
    e('REQUIRES_MANUAL_REVIEW'),
  ],
  REQUIRES_MANUAL_REVIEW: [
    e('CONFIRMED', true),
    e('CAPTURED', true),
    e('FULFILLED', true),
    e('VOID_OR_REFUND_PENDING', true),
    e('REFUNDED', true),
    e('CANCELLED', true),
    e('FAILED', true),
  ],
  // Son durumlar
  REFUNDED: [],
  CANCELLED: [],
  FAILED: [],
  EXPIRED: [],
};

export const TERMINAL: ReadonlySet<BookingStatus> = new Set(
  (Object.keys(TRANSITIONS) as BookingStatus[]).filter((s) => TRANSITIONS[s].length === 0),
);

/** Kesin rezervasyon durumları (PNR/voucher zorunlu). */
export const CONFIRMED_STATES: ReadonlySet<BookingStatus> = new Set([
  'CONFIRMED',
  'CAPTURED',
  'FULFILLED',
]);

export class IllegalTransitionError extends Error {
  constructor(
    readonly from: BookingStatus,
    readonly to: BookingStatus,
    reason = 'tabloda yok',
  ) {
    super(`İzinsiz durum geçişi: ${from} → ${to} (${reason})`);
    this.name = 'IllegalTransitionError';
  }
}

export type Actor = { type: 'USER' | 'GUEST' | 'SYSTEM' | 'PSP' | 'STAFF'; id: string | null };

export function canTransition(from: BookingStatus, to: BookingStatus, actor: Actor): boolean {
  const edge = TRANSITIONS[from].find((x) => x.to === to);
  if (!edge) return false;
  return !edge.staffOnly || actor.type === 'STAFF';
}

export function assertTransition(
  from: BookingStatus,
  to: BookingStatus,
  actor: Actor,
  providerReference: string | null,
): void {
  const edge = TRANSITIONS[from].find((x) => x.to === to);
  if (!edge) throw new IllegalTransitionError(from, to);
  if (edge.staffOnly && actor.type !== 'STAFF') {
    throw new IllegalTransitionError(from, to, 'yalnız yetkili personel');
  }
  if (CONFIRMED_STATES.has(to) && !providerReference) {
    throw new IllegalTransitionError(from, to, 'PNR/voucher olmadan kesin durum olamaz');
  }
}

/** Kullanıcıya gösterilebilir Türkçe zaman çizelgesi notları. */
export const STATUS_NOTES: Readonly<Record<BookingStatus, string>> = {
  DRAFT: 'Rezervasyon başlatıldı.',
  REPRICING: 'Fiyat ve yer durumu sağlayıcıda yeniden doğrulanıyor.',
  PRICE_CHANGED: 'Fiyat değişti; devam etmek için yeni tutarı onaylamanız gerekiyor.',
  AWAITING_PAYMENT: 'Fiyat doğrulandı, ödeme bekleniyor.',
  PAYMENT_AUTHORIZED: 'Provizyon alındı (tutar bloke, henüz tahsil edilmedi).',
  BOOKING_PENDING: 'Sağlayıcı onayı bekleniyor; rezervasyon henüz kesin değil.',
  CONFIRMED: 'Sağlayıcı rezervasyonu kesinleştirdi.',
  CAPTURED: 'Tahsilat tamamlandı.',
  FULFILLED: 'E-bilet veya konaklama belgesi (voucher) e-posta ile gönderildi.',
  PAYMENT_FAILED: 'Ödeme tamamlanamadı; kartınızdan tutar çekilmedi. Tekrar deneyebilirsiniz.',
  BOOKING_FAILED:
    'Sağlayıcı rezervasyonu oluşturamadı; provizyon serbest bırakılacak veya tutar iade edilecek.',
  VOID_OR_REFUND_PENDING: 'Provizyon iptali veya iade işleniyor.',
  REFUNDED: 'Provizyon serbest bırakıldı veya iade tamamlandı.',
  REQUIRES_MANUAL_REVIEW: 'İşleminiz ekibimiz tarafından inceleniyor.',
  FAILED: 'Rezervasyon başlatılamadı.',
  EXPIRED: 'Ödeme süresi doldu.',
  CANCELLATION_REQUESTED: 'İptal talebiniz işleniyor.',
  CANCELLED: 'Rezervasyon iptal edildi.',
};
