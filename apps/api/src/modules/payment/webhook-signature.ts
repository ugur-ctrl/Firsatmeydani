import { timingSafeEqual } from 'node:crypto';
import { hmacSha256Hex } from '../../common/security/digest';

export const SIGNATURE_TOLERANCE_SEC = 300;

/** `X-Signature: t=<unix saniye>,v1=<hex HMAC-SHA256("t.gövde")>` üretir (sandbox PSP tarafı). */
export function signWebhook(secret: string, rawBody: string, timestampSec: number): string {
  return `t=${timestampSec},v1=${hmacSha256Hex(secret, `${timestampSec}.${rawBody}`)}`;
}

export type SignatureCheck =
  { ok: true } | { ok: false; reason: 'MALFORMED' | 'TIMESTAMP_OUT_OF_TOLERANCE' | 'MISMATCH' };

/**
 * İmzayı doğrular: biçim, zaman damgası toleransı (±5 dk, yeniden oynatma saldırısına karşı) ve sabit
 * zamanlı HMAC karşılaştırması. Birden çok `v1` değeri (sır rotasyonu) desteklenir.
 */
export function verifyWebhookSignature(
  secret: string,
  header: string | undefined,
  rawBody: Buffer | string,
  nowSec: number,
  toleranceSec = SIGNATURE_TOLERANCE_SEC,
): SignatureCheck {
  if (!header || header.length > 1024) return { ok: false, reason: 'MALFORMED' };
  let t: number | null = null;
  const sigs: string[] = [];
  for (const part of header.split(',')) {
    const [k, v] = part.trim().split('=', 2);
    if (k === 't' && /^\d{1,12}$/.test(v ?? '')) t = Number(v);
    else if (k === 'v1' && /^[0-9a-f]{64}$/.test(v ?? '')) sigs.push(v!);
  }
  if (t === null || sigs.length === 0) return { ok: false, reason: 'MALFORMED' };
  if (Math.abs(nowSec - t) > toleranceSec)
    return { ok: false, reason: 'TIMESTAMP_OUT_OF_TOLERANCE' };
  const body = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
  const expected = Buffer.from(hmacSha256Hex(secret, `${t}.${body}`), 'hex');
  const match = sigs.some((s) => timingSafeEqual(Buffer.from(s, 'hex'), expected));
  return match ? { ok: true } : { ok: false, reason: 'MISMATCH' };
}
