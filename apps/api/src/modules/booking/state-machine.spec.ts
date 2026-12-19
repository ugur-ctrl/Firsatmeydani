import type { BookingStatus } from '../store/store.types';
import {
  assertTransition,
  canTransition,
  IllegalTransitionError,
  TERMINAL,
  TRANSITIONS,
} from './state-machine';

const SYS = { type: 'SYSTEM' as const, id: null };
const STAFF = { type: 'STAFF' as const, id: 'usr_ops' };

describe('rezervasyon durum makinesi', () => {
  it('sözleşmedeki tüm durumlar tabloda tanımlı', () => {
    expect(Object.keys(TRANSITIONS).sort()).toEqual(
      [
        'DRAFT',
        'REPRICING',
        'PRICE_CHANGED',
        'AWAITING_PAYMENT',
        'PAYMENT_AUTHORIZED',
        'BOOKING_PENDING',
        'CONFIRMED',
        'CAPTURED',
        'FULFILLED',
        'PAYMENT_FAILED',
        'BOOKING_FAILED',
        'VOID_OR_REFUND_PENDING',
        'REFUNDED',
        'REQUIRES_MANUAL_REVIEW',
        'FAILED',
        'EXPIRED',
        'CANCELLATION_REQUESTED',
        'CANCELLED',
      ].sort(),
    );
    expect([...TERMINAL].sort()).toEqual(['CANCELLED', 'EXPIRED', 'FAILED', 'REFUNDED']);
  });

  it('mutlu yol izinli', () => {
    const path: BookingStatus[] = [
      'DRAFT',
      'REPRICING',
      'AWAITING_PAYMENT',
      'PAYMENT_AUTHORIZED',
      'BOOKING_PENDING',
      'CONFIRMED',
      'CAPTURED',
      'FULFILLED',
    ];
    for (let i = 1; i < path.length; i++) {
      expect(() => assertTransition(path[i - 1], path[i], SYS, 'MOCK-1')).not.toThrow();
    }
  });

  it('izinsiz geçişler reddedilir', () => {
    expect(() => assertTransition('AWAITING_PAYMENT', 'CAPTURED', SYS, 'X')).toThrow(
      IllegalTransitionError,
    );
    expect(() => assertTransition('DRAFT', 'CONFIRMED', SYS, 'X')).toThrow(IllegalTransitionError);
    expect(() => assertTransition('REFUNDED', 'AWAITING_PAYMENT', SYS, null)).toThrow(
      IllegalTransitionError,
    );
    // Tahsilat, sağlayıcı onayından önce olamaz.
    expect(() => assertTransition('PAYMENT_AUTHORIZED', 'CAPTURED', SYS, null)).toThrow(
      IllegalTransitionError,
    );
  });

  it('PNR/voucher olmadan CONFIRMED yok', () => {
    expect(() => assertTransition('BOOKING_PENDING', 'CONFIRMED', SYS, null)).toThrow(/PNR/);
    expect(() => assertTransition('BOOKING_PENDING', 'CONFIRMED', SYS, 'MOCK-ABC')).not.toThrow();
  });

  it('manuel inceleme çözümü yalnız personel', () => {
    expect(canTransition('REQUIRES_MANUAL_REVIEW', 'REFUNDED', SYS)).toBe(false);
    expect(canTransition('REQUIRES_MANUAL_REVIEW', 'REFUNDED', STAFF)).toBe(true);
    expect(() => assertTransition('REQUIRES_MANUAL_REVIEW', 'CANCELLED', SYS, null)).toThrow(
      /personel/,
    );
  });

  it('son durumlardan çıkış yok, son olmayan her durumdan çıkış var', () => {
    for (const [from, edges] of Object.entries(TRANSITIONS)) {
      expect(edges.length === 0).toBe(TERMINAL.has(from as BookingStatus));
    }
  });
});
