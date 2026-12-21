import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';

export const PII_CIPHER = Symbol('PII_CIPHER');

/**
 * Alan düzeyinde PII şifreleme: AES-256-GCM, kayıt başına rastgele 12 bayt IV, 16 bayt etiket.
 * Biçim: `v<sürüm>.<iv>.<etiket>.<şifreli metin>` (base64url). AAD olarak kaydın kimliği verilir; böylece
 * şifreli alan başka bir satıra kopyalanırsa çözülmez. Anahtar rotasyonu: yeni yazımlar güncel sürümle,
 * eski sürümlü kayıtlar anahtarlıkta tutulan önceki anahtarla çözülür.
 */
export class PiiCipher {
  private readonly keys = new Map<number, Buffer>();

  constructor(
    readonly currentVersion: number,
    currentKeyB64: string,
    previous?: { version: number; keyB64: string },
  ) {
    this.keys.set(currentVersion, decode(currentKeyB64));
    if (previous) this.keys.set(previous.version, decode(previous.keyB64));
  }

  encrypt(plaintext: string, aad: string): string {
    const key = this.keys.get(this.currentVersion)!;
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(aad, 'utf8'));
    const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [`v${this.currentVersion}`, iv, tag, ct]
      .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
      .join('.');
  }

  decrypt(payload: string, aad: string): string {
    const [ver, iv, tag, ct] = payload.split('.');
    const version = Number(ver?.slice(1));
    const key = this.keys.get(version);
    if (!key || !iv || !tag || ct === undefined)
      throw new Error('PII çözülemedi: bilinmeyen biçim/sürüm');
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ct, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  /**
   * Kör indeks (aranabilir özet): HMAC-SHA256(HKDF(güncel anahtar, "blind-index"), normalize değer).
   * Anahtar rotasyonunda indeksler yeniden hesaplanmalıdır (bkz. docs/RUNBOOK_DAGITIM.md).
   */
  blindIndex(value: string): string {
    return this.blindIndexWith(this.currentVersion, value);
  }

  /**
   * Arama için tüm anahtarlarla kör indeksler (önce güncel). Rotasyon sürerken henüz yeniden
   * hesaplanmamış satırlar da bulunur; yeniden indeksleme bitince önceki anahtar anahtarlıktan çıkarılır.
   */
  blindIndexes(value: string): string[] {
    const versions = [
      this.currentVersion,
      ...[...this.keys.keys()].filter((v) => v !== this.currentVersion),
    ];
    return versions.map((v) => this.blindIndexWith(v, value));
  }

  private blindIndexWith(version: number, value: string): string {
    const key = Buffer.from(
      hkdfSync('sha256', this.keys.get(version)!, Buffer.alloc(0), 'blind-index', 32),
    );
    return createHmac('sha256', key).update(value.trim().toLowerCase(), 'utf8').digest('hex');
  }

  encryptJson(value: unknown, aad: string): string {
    return this.encrypt(JSON.stringify(value), aad);
  }

  decryptJson<T>(payload: string, aad: string): T {
    return JSON.parse(this.decrypt(payload, aad)) as T;
  }

  static versionOf(payload: string): number {
    return Number(payload.split('.')[0]?.slice(1));
  }
}

function decode(b64: string): Buffer {
  const key = Buffer.from(b64, 'base64');
  if (key.length !== 32) throw new Error('PII anahtarı 32 bayt olmalı');
  return key;
}
