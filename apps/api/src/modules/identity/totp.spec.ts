import {
  base32Decode,
  base32Encode,
  generateRecoveryCode,
  generateTotpSecret,
  normalizeRecoveryCode,
  otpauthUri,
  totpAt,
  totpStep,
  verifyTotp,
} from './totp';

/** RFC 6238 Ek B test vektörleri (SHA-1, anahtar "12345678901234567890"); 6 haneli son ekler. */
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));
const VECTORS: [number, string][] = [
  [59, '287082'],
  [1111111109, '081804'],
  [1111111111, '050471'],
  [1234567890, '005924'],
  [2000000000, '279037'],
  [20000000000, '353130'],
];

describe('TOTP (RFC 6238)', () => {
  it('base32 gidiş-dönüş', () => {
    expect(RFC_SECRET).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode(RFC_SECRET).toString()).toBe('12345678901234567890');
    expect(base32Decode('gezd gnbv-gy3t')).toEqual(base32Decode('GEZDGNBVGY3T'));
  });

  it.each(VECTORS)('T=%i → %s', (t, code) => {
    expect(totpAt(RFC_SECRET, totpStep(t * 1000))).toBe(code);
    expect(verifyTotp(RFC_SECRET, code, t * 1000)).toBe(totpStep(t * 1000));
  });

  it('±1 adım pencere; dışındaki kodlar ve biçimsiz girdiler reddedilir', () => {
    const now = 1111111111 * 1000;
    const step = totpStep(now);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 1), now)).toBe(step - 1);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step + 1), now)).toBe(step + 1);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 2), now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, '12345', now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, 'abcdef', now)).toBeNull();
  });

  it('üretilen sır 160 bit; otpauth adresi parametreleri taşır', () => {
    const s = generateTotpSecret();
    expect(base32Decode(s)).toHaveLength(20);
    const uri = otpauthUri('Fırsatmeydanı', 'a@example.test', s);
    expect(uri).toMatch(/^otpauth:\/\/totp\//);
    expect(uri).toContain(`secret=${s}`);
    expect(uri).toMatch(/algorithm=SHA1/);
    expect(uri).toMatch(/digits=6/);
    expect(uri).toMatch(/period=30/);
  });

  it('kurtarma kodu biçimi ve normalleştirme', () => {
    const c = generateRecoveryCode();
    expect(c).toMatch(/^[A-Z2-7]{4}-[A-Z2-7]{4}-[A-Z2-7]{4}-[A-Z2-7]{4}$/);
    expect(normalizeRecoveryCode(c.toLowerCase().replace(/-/g, ' '))).toBe(
      normalizeRecoveryCode(c),
    );
    expect(new Set(Array.from({ length: 50 }, generateRecoveryCode)).size).toBe(50);
  });
});
