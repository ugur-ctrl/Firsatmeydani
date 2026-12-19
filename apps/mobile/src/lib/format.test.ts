import {
  formatDay,
  formatDuration,
  formatInstantTR,
  formatLocalTime,
  formatMoney,
  formatMoneyWhole,
  formatVerifiedAgo,
} from './format';

// Intl çıktısındaki boşluklar (U+00A0/U+202F) için normalleştirme
const n = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('Türkçe para biçimi', () => {
  it('amountMinor (kuruş) → tr-TR TRY', () => {
    expect(n(formatMoney({ amountMinor: 123456, currency: 'TRY' }))).toBe('₺1.234,56');
    expect(n(formatMoney({ amountMinor: 5, currency: 'TRY' }))).toBe('₺0,05');
    expect(n(formatMoney({ amountMinor: 145340000, currency: 'TRY' }))).toBe('₺1.453.400,00');
  });
  it('kuruşsuz kısa gösterim', () => {
    expect(n(formatMoneyWhole(250000))).toBe('₺2.500');
  });
});

describe('Türkçe tarih/saat biçimi', () => {
  it('*Local alanından saat ofset dönüştürülmeden alınır', () => {
    expect(formatLocalTime('2027-01-15T00:50:00+03:00')).toBe('00:50');
    expect(formatLocalTime('2027-07-01T23:05:00+02:00')).toBe('23:05');
  });
  it('takvim günü Türkçe ay ve gün adıyla', () => {
    expect(formatDay('2027-01-15')).toBe('15 Oca 2027 Cum');
    expect(formatDay('2027-01-15T00:50:00+03:00', { short: true })).toBe('15 Oca Cum');
  });
  it('UTC an Türkiye saatine (UTC+3) çevrilir', () => {
    expect(formatInstantTR('2026-12-18T21:30:00.000Z')).toBe('19 Ara 2026 00:30');
  });
  it('süre', () => {
    expect(formatDuration(65)).toBe('1 sa 5 dk');
    expect(formatDuration(120)).toBe('2 sa');
    expect(formatDuration(45)).toBe('45 dk');
  });
  it('son doğrulama zamanı', () => {
    const now = new Date('2026-12-18T10:00:00.000Z');
    expect(formatVerifiedAgo('2026-12-18T09:59:40.000Z', now)).toBe('az önce doğrulandı');
    expect(formatVerifiedAgo('2026-12-18T09:55:00.000Z', now)).toBe('5 dk önce doğrulandı');
    expect(formatVerifiedAgo('2026-12-18T07:00:00.000Z', now)).toBe('3 sa önce doğrulandı');
    expect(formatVerifiedAgo('2026-12-16T07:00:00.000Z', now)).toBe(
      '16 Ara 2026 10:00 tarihinde doğrulandı',
    );
  });
});
