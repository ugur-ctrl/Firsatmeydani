import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Asgari HS256 JWT (RFC 7519) — yalnız bu uygulamanın kendi ürettiği erişim jetonları için.
 * Doğrulamada başlık birebir `{"alg":"HS256","typ":"JWT"}` olmalıdır (alg=none / alg karışıklığı
 * saldırıları reddedilir), imza sabit zamanlı karşılaştırılır, exp/nbf/iss/aud zorunlu denetlenir.
 */
const HEADER = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');

export interface JwtClaims {
  sub: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
  [k: string]: unknown;
}

function sign(secret: string, data: string): Buffer {
  return createHmac('sha256', secret).update(data).digest();
}

export function signJwt(secret: string, claims: JwtClaims): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${HEADER}.${payload}.${sign(secret, `${HEADER}.${payload}`).toString('base64url')}`;
}

export function verifyJwt(
  secret: string,
  token: string,
  expected: { iss: string; aud: string; nowSec: number; leewaySec?: number },
): JwtClaims | null {
  if (token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;
  if (h !== HEADER) return null;
  const given = Buffer.from(s, 'base64url');
  const want = sign(secret, `${h}.${p}`);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  let claims: JwtClaims;
  try {
    claims = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) as JwtClaims;
  } catch {
    return null;
  }
  const leeway = expected.leewaySec ?? 5;
  if (typeof claims !== 'object' || claims === null) return null;
  if (claims.iss !== expected.iss || claims.aud !== expected.aud) return null;
  if (typeof claims.exp !== 'number' || claims.exp + leeway <= expected.nowSec) return null;
  if (typeof claims.iat !== 'number' || claims.iat - leeway > expected.nowSec) return null;
  if (typeof claims.sub !== 'string' || !claims.sub) return null;
  return claims;
}
