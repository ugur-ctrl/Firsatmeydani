import { qrMatrix } from './qr';

describe('istemci tarafı QR', () => {
  it('otpauth adresinden kare modül matrisi üretir (dış servis yok)', () => {
    const m = qrMatrix(
      'otpauth://totp/F%C4%B1rsatmeydan%C4%B1:test%40example.test?secret=JBSWY3DPEHPK3PXP&issuer=Firsatmeydani',
    );
    expect(m.length).toBeGreaterThanOrEqual(21);
    expect(m.every((row) => row.length === m.length)).toBe(true);
    // Sol üst konum deseni: 7×7 çerçeve koyu
    expect(m[0]!.slice(0, 7).every(Boolean)).toBe(true);
    expect(m[6]!.slice(0, 7).every(Boolean)).toBe(true);
    expect(m[1]![1]).toBe(false);
  });
});
