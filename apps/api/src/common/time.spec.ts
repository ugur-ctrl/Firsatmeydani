import { addDays, daysBetween, localDate, offsetMinutes, toLocalIso, zonedToUtc } from './time';

describe('saat dilimi yardımcıları', () => {
  it('Türkiye yıl boyu UTC+3 (yaz saati yok)', () => {
    expect(offsetMinutes(new Date('2027-01-15T12:00:00Z'), 'Europe/Istanbul')).toBe(180);
    expect(offsetMinutes(new Date('2027-07-15T12:00:00Z'), 'Europe/Istanbul')).toBe(180);
  });

  it('Berlin yaz saatine geçişte ofset değişir (28 Mart 2027)', () => {
    expect(toLocalIso(new Date('2027-03-28T00:30:00Z'), 'Europe/Berlin')).toBe(
      '2027-03-28T01:30:00+01:00',
    );
    expect(toLocalIso(new Date('2027-03-28T01:30:00Z'), 'Europe/Berlin')).toBe(
      '2027-03-28T03:30:00+02:00',
    );
  });

  it('gece yarısı sonrası yerel saat UTC’de önceki güne düşer', () => {
    const d = zonedToUtc('2027-01-10', 50, 'Europe/Istanbul'); // 00:50 yerel
    expect(d.toISOString()).toBe('2027-01-09T21:50:00.000Z');
    expect(localDate(d, 'Europe/Istanbul')).toBe('2027-01-10');
    expect(toLocalIso(d, 'Europe/Istanbul')).toBe('2027-01-10T00:50:00+03:00');
  });

  it('yaz saatli bölgede yerel saat → UTC doğru çevrilir', () => {
    expect(zonedToUtc('2027-07-01', 12 * 60, 'Europe/Berlin').toISOString()).toBe(
      '2027-07-01T10:00:00.000Z',
    );
    expect(zonedToUtc('2027-01-01', 12 * 60, 'Europe/Berlin').toISOString()).toBe(
      '2027-01-01T11:00:00.000Z',
    );
  });

  it('Türkiye takvim günü UTC gününden farklı olabilir', () => {
    expect(localDate(new Date('2026-12-18T21:30:00Z'), 'Europe/Istanbul')).toBe('2026-12-19');
  });

  it('gün aritmetiği', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-12-18', '2027-01-02')).toBe(15);
  });
});
