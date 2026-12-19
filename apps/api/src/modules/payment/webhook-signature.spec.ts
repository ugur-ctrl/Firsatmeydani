import { signWebhook, verifyWebhookSignature } from './webhook-signature';

const SECRET = 'test_secret_0123456789abcdef0123456789';
const body = '{"eventId":"evt_1"}';

describe('webhook HMAC imzası', () => {
  const t = 1_800_000_000;
  it('geçerli imza kabul', () => {
    expect(verifyWebhookSignature(SECRET, signWebhook(SECRET, body, t), body, t + 10)).toEqual({
      ok: true,
    });
  });
  it('5 dk tolerans dışı reddedilir (yeniden oynatma)', () => {
    const sig = signWebhook(SECRET, body, t);
    expect(verifyWebhookSignature(SECRET, sig, body, t + 301)).toEqual({
      ok: false,
      reason: 'TIMESTAMP_OUT_OF_TOLERANCE',
    });
    expect(verifyWebhookSignature(SECRET, sig, body, t - 301).ok).toBe(false);
  });
  it('gövde veya sır değişirse reddedilir', () => {
    const sig = signWebhook(SECRET, body, t);
    expect(verifyWebhookSignature(SECRET, sig, body + ' ', t)).toEqual({
      ok: false,
      reason: 'MISMATCH',
    });
    expect(verifyWebhookSignature('baska', sig, body, t).ok).toBe(false);
  });
  it('bozuk başlık reddedilir; sır rotasyonu için birden çok v1', () => {
    expect(verifyWebhookSignature(SECRET, undefined, body, t).ok).toBe(false);
    expect(verifyWebhookSignature(SECRET, 't=abc,v1=zz', body, t)).toEqual({
      ok: false,
      reason: 'MALFORMED',
    });
    const good = signWebhook(SECRET, body, t).split(',')[1];
    expect(verifyWebhookSignature(SECRET, `t=${t},v1=${'0'.repeat(64)},${good}`, body, t).ok).toBe(
      true,
    );
  });
});
