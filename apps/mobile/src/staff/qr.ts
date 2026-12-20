import qrcode from 'qrcode-generator';

/**
 * `otpauth://` adresinden QR modül matrisi (true = koyu). Tamamen istemcide üretilir: gizli anahtar hiçbir
 * dış QR servisine gönderilmez. Hata düzeltme M; sürüm otomatik.
 */
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}
