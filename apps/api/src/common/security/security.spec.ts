import { randomBytes } from 'node:crypto';
import { isValidTckn } from '../../modules/booking/booking.schemas';
import { isAllowedReturnUrl } from '../../modules/booking/booking.config';
import { signJwt, verifyJwt } from '../../modules/identity/jwt';
import { canonicalJson, safeEqual } from './digest';
import { maskEmail, maskPhone, redactPii } from './mask';
import { PiiCipher } from './pii-cipher';
import { InMemoryRateLimiter } from './rate-limiter';

const key = () => randomBytes(32).toString('base64');

describe('PII şifreleme (AES-256-GCM)', () => {
  const c = new PiiCipher(2, key());
  it('gidiş-dönüş; düz metin şifreli metinde görünmez; IV rastgele', () => {
    const a = c.encrypt('Ayşe Yılmaz', 'booking:bk_1');
    expect(a).toMatch(/^v2\./);
    expect(a).not.toContain('Ayşe');
    expect(c.encrypt('Ayşe Yılmaz', 'booking:bk_1')).not.toBe(a);
    expect(c.decrypt(a, 'booking:bk_1')).toBe('Ayşe Yılmaz');
  });
  it('AAD başka kayda bağlanamaz; değiştirilmiş metin reddedilir', () => {
    const a = c.encrypt('gizli', 'booking:bk_1');
    expect(() => c.decrypt(a, 'booking:bk_2')).toThrow();
    const parts = a.split('.');
    parts[3] = Buffer.from('xxxxx').toString('base64url');
    expect(() => c.decrypt(parts.join('.'), 'booking:bk_1')).toThrow();
  });
  it('anahtar rotasyonu: eski sürüm önceki anahtarla çözülür', () => {
    const k1 = key();
    const old = new PiiCipher(1, k1).encrypt('eski', 'x');
    const rotated = new PiiCipher(2, key(), { version: 1, keyB64: k1 });
    expect(rotated.decrypt(old, 'x')).toBe('eski');
    expect(PiiCipher.versionOf(rotated.encrypt('yeni', 'x'))).toBe(2);
    expect(() => new PiiCipher(2, key()).decrypt(old, 'x')).toThrow(/sürüm/);
  });
});

describe('log maskeleme', () => {
  it('PII alanları maskelenir', () => {
    expect(maskEmail('ayse@example.com')).toBe('a***@example.com');
    expect(maskPhone('+905551112233')).toMatch(/\*+33$/);
    const out = redactPii({
      contact: { email: 'a@b.com' },
      travellers: [{ firstName: 'A' }],
      id: 'bk_1',
      nested: { phone: '+905551112233' },
    });
    expect(out).toEqual({
      contact: '[MASKELENDİ]',
      travellers: '[MASKELENDİ]',
      id: 'bk_1',
      nested: { phone: '***********33' },
    });
  });
});

describe('JWT (HS256)', () => {
  const s = 'x'.repeat(40);
  const claims = { sub: 'usr_1', iss: 'i', aud: 'a', iat: 1000, exp: 1900, jti: 'j' };
  const exp = { iss: 'i', aud: 'a', nowSec: 1500 };
  it('geçerli jeton', () => expect(verifyJwt(s, signJwt(s, claims), exp)?.sub).toBe('usr_1'));
  it('süresi dolmuş, yanlış aud/iss, yanlış sır reddedilir', () => {
    expect(verifyJwt(s, signJwt(s, claims), { ...exp, nowSec: 2000 })).toBeNull();
    expect(verifyJwt(s, signJwt(s, claims), { ...exp, aud: 'b' })).toBeNull();
    expect(verifyJwt('y'.repeat(40), signJwt(s, claims), exp)).toBeNull();
  });
  it('alg=none ve başlık değişikliği reddedilir', () => {
    const [, p] = signJwt(s, claims).split('.');
    const none = Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url');
    expect(verifyJwt(s, `${none}.${p}.`, exp)).toBeNull();
    const tampered = Buffer.from(JSON.stringify({ ...claims, sub: 'usr_admin' })).toString(
      'base64url',
    );
    const t = signJwt(s, claims).split('.');
    expect(verifyJwt(s, `${t[0]}.${tampered}.${t[2]}`, exp)).toBeNull();
  });
});

describe('yardımcılar', () => {
  it('T.C. kimlik algoritması', () => {
    expect(isValidTckn('10000000146')).toBe(true);
    expect(isValidTckn('12345678901')).toBe(false);
    expect(isValidTckn('01234567890')).toBe(false);
  });
  it('dönüş adresi izinli listesi', () => {
    const list = ['http://localhost:8081/', 'firsatmeydani://'];
    expect(isAllowedReturnUrl('http://localhost:8081/odeme', list)).toBe(true);
    expect(isAllowedReturnUrl('firsatmeydani://odeme?x=1', list)).toBe(true);
    expect(isAllowedReturnUrl('http://localhost:8081.kotu.com/', list)).toBe(false);
    expect(isAllowedReturnUrl('http://user@localhost:8081/', list)).toBe(false);
    expect(isAllowedReturnUrl('https://localhost:8081/', list)).toBe(false);
    expect(isAllowedReturnUrl('javascript:alert(1)', list)).toBe(false);
  });
  it('kanonik JSON anahtar sırasından bağımsız; sabit zamanlı eşitlik', () => {
    expect(canonicalJson({ b: 1, a: [{ d: 2, c: 3 }] })).toBe(
      canonicalJson({ a: [{ c: 3, d: 2 }], b: 1 }),
    );
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
  });
  it('bellek içi rate limiter pencere sonunda sıfırlanır', async () => {
    let now = 0;
    const rl = new InMemoryRateLimiter(() => now);
    expect((await rl.hit('k', 2, 10)).allowed).toBe(true);
    expect((await rl.hit('k', 2, 10)).allowed).toBe(true);
    expect((await rl.hit('k', 2, 10)).allowed).toBe(false);
    now = 10_001;
    expect((await rl.hit('k', 2, 10)).allowed).toBe(true);
  });
});
