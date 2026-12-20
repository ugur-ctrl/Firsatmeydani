import { randomUUID } from 'node:crypto';
import { createStaff, StaffRole } from '../../prisma/create-staff';
import { PII_CIPHER, PiiCipher } from '../../src/common/security/pii-cipher';
import { totpAt, totpStep } from '../../src/modules/identity/totp';
import type { Harness } from './booking';

export const STAFF_PASSWORD = 'personel-parola-uzun-1';

export interface StaffSession {
  userId: string;
  email: string;
  token: string;
  refreshToken: string;
  secret?: string;
  recoveryCodes?: string[];
}

/** Geçerli adımın TOTP kodu. */
export function currentCode(h: Harness, secret: string): string {
  return totpAt(secret, totpStep(h.clock.now().getTime()));
}

/** Test personeli (yalnız test alan adı) oluşturur, giriş yapar; `mfa` ise TOTP kurulumunu tamamlar. */
export async function staffSession(
  h: Harness,
  roles: StaffRole[],
  opts: { mfa?: boolean } = {},
): Promise<StaffSession> {
  const email = `${roles.join('-').toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`;
  const { id } = await createStaff(
    h.data,
    h.app.get<PiiCipher>(PII_CIPHER),
    h.clock.now(),
    { email, roles, fullName: 'Test Personel' },
    STAFF_PASSWORD,
  );
  const login = await h
    .http()
    .post('/v1/auth/login')
    .send({ email, password: STAFF_PASSWORD })
    .expect(200);
  const session: StaffSession = {
    userId: id,
    email,
    token: login.body.accessToken,
    refreshToken: login.body.refreshToken,
  };
  if (opts.mfa === false) return session;
  const setup = await h.http().post('/v1/auth/mfa/setup').set(bearer(session.token)).expect(200);
  const act = await h
    .http()
    .post('/v1/auth/mfa/activate')
    .set(bearer(session.token))
    .send({ code: currentCode(h, setup.body.secret) })
    .expect(200);
  // Aynı kod tekrar kullanılamaz; sonraki doğrulamalar için bir adım ilerle.
  h.clock.advance(30_000);
  return {
    ...session,
    token: act.body.tokens.accessToken,
    refreshToken: act.body.tokens.refreshToken,
    secret: setup.body.secret,
    recoveryCodes: act.body.recoveryCodes,
  };
}

export function bearer(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}
