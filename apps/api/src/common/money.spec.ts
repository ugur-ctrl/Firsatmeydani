import { assertMinor, MAX_MINOR, multiplyMinor, parseRateMicro } from './money';

describe('para (kuruş, tamsayı)', () => {
  it('kur metnini ölçekli tamsayıya çevirir', () => {
    expect(parseRateMicro('49.8')).toBe(49_800_000n);
    expect(parseRateMicro('1')).toBe(1_000_000n);
    expect(() => parseRateMicro('1e3')).toThrow();
  });

  it('çarpımda yarım-yukarı yuvarlar, float hatası yok', () => {
    // 0,10 EUR × 49,80 = 4,98 TL
    expect(multiplyMinor(10, parseRateMicro('49.8'))).toBe(498);
    // 0,01 × 0,5 = 0,005 → 0,01 (yarım-yukarı)
    expect(multiplyMinor(1, parseRateMicro('0.5'))).toBe(1);
    expect(multiplyMinor(123_456_789, parseRateMicro('1.000001'))).toBe(123_456_912);
  });

  it('geçersiz tutarları reddeder', () => {
    expect(() => assertMinor(1.5)).toThrow();
    expect(() => assertMinor(-1)).toThrow();
    expect(() => assertMinor(MAX_MINOR + 1)).toThrow();
    expect(() => assertMinor(MAX_MINOR)).not.toThrow();
  });
});
