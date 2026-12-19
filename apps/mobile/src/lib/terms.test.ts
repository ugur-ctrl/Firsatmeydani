import { cancellationMode, POLLING_STATUSES } from './terms';

describe('cancellationMode (sözleşme 0.3.x iptal kuralları)', () => {
  it.each([
    ['AWAITING_PAYMENT', false, 'beforePayment'],
    ['PAYMENT_FAILED', false, 'beforePayment'],
    ['PRICE_CHANGED', false, 'beforePayment'],
    ['CAPTURED', true, 'afterConfirm'],
    ['FULFILLED', true, 'afterConfirm'],
    ['CONFIRMED', true, null], // tahsilat tamamlanmadan talep açılamaz
    ['BOOKING_PENDING', false, null],
    ['FULFILLED', false, null], // isConfirmed false ise asla
    ['CANCELLATION_REQUESTED', false, null],
    ['REFUNDED', false, null],
  ] as const)('%s (isConfirmed=%s) → %s', (status, isConfirmed, expected) => {
    expect(cancellationMode({ status, isConfirmed })).toBe(expected);
  });

  it('ara durumlarda yoklama sürer, son durumlarda durur', () => {
    expect(POLLING_STATUSES).toEqual(
      expect.arrayContaining(['CAPTURED', 'CANCELLATION_REQUESTED']),
    );
    expect(POLLING_STATUSES).not.toContain('FULFILLED');
    expect(POLLING_STATUSES).not.toContain('REFUNDED');
  });
});
