import {
  isProviderReference,
  isTotpCode,
  isValidReason,
  normalizeRecoveryCode,
  parseAmountMinor,
  parseRange,
  parseTrDate,
  toTrDate,
} from './validation';

describe('personel form denetimleri', () => {
  it('gerekçe en az 10, en fazla 500 karakter (boşluklar sayılmaz)', () => {
    expect(isValidReason('kısa')).toBe(false);
    expect(isValidReason('   123456789   ')).toBe(false);
    expect(isValidReason('1234567890')).toBe(true);
    expect(isValidReason('x'.repeat(501))).toBe(false);
  });
  it('TOTP 6 hane, kurtarma kodu 4×4 Base32', () => {
    expect(isTotpCode('123456')).toBe(true);
    expect(isTotpCode('12345a')).toBe(false);
    expect(normalizeRecoveryCode(' abcd-efgh-ijkl-mnop ')).toBe('ABCD-EFGH-IJKL-MNOP');
    expect(normalizeRecoveryCode('ABCDEFGHIJKLMNOP')).toBe('ABCDEFGHIJKLMNOP');
    expect(normalizeRecoveryCode('ABCD-EFGH-IJKL-MN01')).toBeNull();
  });
  it('PNR/voucher deseni', () => {
    expect(isProviderReference('MCK6B2586')).toBe(true);
    expect(isProviderReference('AB1')).toBe(false);
    expect(isProviderReference('AB 12')).toBe(false);
  });
  it('tutar Türkçe biçimden kuruşa', () => {
    expect(parseAmountMinor('150')).toBe(15000);
    expect(parseAmountMinor('150,5')).toBe(15050);
    expect(parseAmountMinor('1.234,56')).toBe(123456);
    expect(parseAmountMinor('1.234,56 TL')).toBe(123456);
    expect(parseAmountMinor('0')).toBeNull();
    expect(parseAmountMinor('12,345')).toBeNull();
    expect(parseAmountMinor('abc')).toBeNull();
  });
  it('GG.AA.YYYY Türkiye günü (UTC+3)', () => {
    expect(parseTrDate('05.03.2027')?.toISOString()).toBe('2027-03-04T21:00:00.000Z');
    expect(parseTrDate('31.02.2027')).toBeNull();
    expect(toTrDate(new Date('2027-03-04T21:30:00Z'))).toBe('05.03.2027');
  });
  it('mutabakat aralığı en fazla 31 gün', () => {
    expect(parseRange('01.01.2027', '31.01.2027')).toEqual({
      ok: true,
      from: '2026-12-31T21:00:00.000Z',
      to: '2027-01-31T20:59:59.999Z',
    });
    expect(parseRange('01.01.2027', '01.02.2027')).toEqual({ ok: false, error: 'tooLong' });
    expect(parseRange('10.01.2027', '01.01.2027')).toEqual({ ok: false, error: 'invalid' });
    expect(parseRange('2027-01-01', '01.01.2027')).toEqual({ ok: false, error: 'invalid' });
  });
});
