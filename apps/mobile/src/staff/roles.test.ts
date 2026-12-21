import { PERMISSIONS, can, canDecideRefund, cancellationDecisions, isStaff } from './roles';

const u = (...roles: string[]) => ({ id: 'usr_1', roles: roles as never });

describe('personel yetki eşlemesi (YETKI_MATRISI)', () => {
  it('müşteri personel değildir ve hiçbir ekrana erişemez', () => {
    expect(isStaff(u('CUSTOMER'))).toBe(false);
    for (const p of Object.keys(PERMISSIONS)) expect(can(u('CUSTOMER'), p as never)).toBe(false);
  });

  it('matristeki her uç-rol çifti', () => {
    expect(can(u('FINANCE'), 'manualReview')).toBe(false);
    expect(can(u('SUPPORT'), 'resolve')).toBe(false);
    expect(can(u('OPERATIONS'), 'resolve')).toBe(true);
    expect(can(u('SUPPORT'), 'refunds')).toBe(false);
    expect(can(u('FINANCE'), 'requestRefund')).toBe(false);
    expect(can(u('OPERATIONS'), 'decideRefund')).toBe(false);
    expect(can(u('FINANCE'), 'decideRefund')).toBe(true);
    expect(can(u('SUPPORT'), 'decideCancellation')).toBe(false);
    expect(can(u('FINANCE'), 'providers')).toBe(false);
    expect(can(u('OPERATIONS'), 'reconciliation')).toBe(false);
    expect(can(u('OPERATIONS'), 'audit')).toBe(false);
    expect(can(u('ADMIN'), 'audit')).toBe(true);
  });

  it('roller birleşir', () => {
    expect(can(u('SUPPORT', 'FINANCE'), 'decideRefund')).toBe(true);
    expect(can(u('SUPPORT', 'FINANCE'), 'manualReview')).toBe(true);
  });

  it('dört göz: talep eden onaylayamaz; yalnız AWAITING_APPROVAL', () => {
    const refund = { status: 'AWAITING_APPROVAL', requestedBy: 'usr_1' };
    expect(canDecideRefund(u('ADMIN'), refund)).toBe(false);
    expect(canDecideRefund({ id: 'usr_2', roles: ['FINANCE'] }, refund)).toBe(true);
    expect(
      canDecideRefund({ id: 'usr_2', roles: ['FINANCE'] }, { ...refund, status: 'PENDING' }),
    ).toBe(false);
    expect(canDecideRefund({ id: 'usr_2', roles: ['OPERATIONS'] }, refund)).toBe(false);
  });

  it('iptal/değişiklik karar seçenekleri sunucu tablosuyla aynı', () => {
    expect(cancellationDecisions('CHANGE', 'IN_REVIEW')).toEqual(['APPROVE', 'REJECT']);
    expect(cancellationDecisions('CHANGE', 'APPROVED')).toEqual(['COMPLETE', 'REJECT']);
    expect(cancellationDecisions('CANCEL', 'IN_REVIEW')).toEqual(['REJECT', 'COMPLETE']);
    expect(cancellationDecisions('CANCEL', 'RECEIVED')).toEqual([]);
    expect(cancellationDecisions('CHANGE', 'COMPLETED')).toEqual([]);
  });
});
