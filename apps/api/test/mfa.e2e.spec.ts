/**
 * Personel MFA (TOTP, RFC 6238): kurulum, doğrulama, tekrar kullanım engeli, kurtarma kodları ve
 * MFA'sız oturumun backoffice'e erişememesi. Yanıtlar sözleşmeyle doğrulanır.
 */
import { harness, Harness, register } from './support/booking';
import { expectMatchesResponse } from './support/openapi';
import { bearer, currentCode, STAFF_PASSWORD, staffSession } from './support/staff';

describe('Personel MFA (e2e)', () => {
  let h: Harness;
  afterEach(async () => h?.close());

  const login = (email: string) =>
    h.http().post('/v1/auth/login').send({ email, password: STAFF_PASSWORD }).expect(200);

  it('kurulum: SETUP_REQUIRED → setup → hatalı kod 401 → doğru kod ile etkin; 10 kurtarma kodu', async () => {
    h = await harness();
    const s = await staffSession(h, ['OPERATIONS'], { mfa: false });
    const first = await login(s.email);
    expectMatchesResponse('post', '/auth/login', 200, first.body);
    expect(first.body.mfaStatus).toBe('SETUP_REQUIRED');
    expect(first.body.user.mfaEnabled).toBe(false);
    const denied = await h.http().get('/v1/admin/bookings').set(bearer(s.token)).expect(403);
    expect(denied.body.code).toBe('MFA_REQUIRED');

    // Kurulmadan doğrulama ve etkinleştirme.
    expect(
      (
        await h
          .http()
          .post('/v1/auth/mfa/verify')
          .set(bearer(s.token))
          .send({ code: '123456' })
          .expect(409)
      ).body.code,
    ).toBe('MFA_NOT_ENABLED');
    expect(
      (
        await h
          .http()
          .post('/v1/auth/mfa/activate')
          .set(bearer(s.token))
          .send({ code: '123456' })
          .expect(409)
      ).body.code,
    ).toBe('MFA_SETUP_NOT_STARTED');

    const setup = await h.http().post('/v1/auth/mfa/setup').set(bearer(s.token)).expect(200);
    expectMatchesResponse('post', '/auth/mfa/setup', 200, setup.body);
    expect(setup.body.otpauthUri).toMatch(/^otpauth:\/\/totp\/.+secret=[A-Z2-7]+.*period=30/);
    const user = await h.data.tx((r) => r.findUserById(s.userId));
    expect(user?.mfaPendingCipher).not.toContain(setup.body.secret); // sır şifreli saklanır

    const wrong = await h
      .http()
      .post('/v1/auth/mfa/activate')
      .set(bearer(s.token))
      .send({ code: '000000' })
      .expect(401);
    expectMatchesResponse('post', '/auth/mfa/activate', 401, wrong.body);
    expect(wrong.body.code).toBe('MFA_INVALID_CODE');
    await h
      .http()
      .post('/v1/auth/mfa/activate')
      .set(bearer(s.token))
      .send({ code: '12345' })
      .expect(422);

    const act = await h
      .http()
      .post('/v1/auth/mfa/activate')
      .set(bearer(s.token))
      .send({ code: currentCode(h, setup.body.secret) })
      .expect(200);
    expectMatchesResponse('post', '/auth/mfa/activate', 200, act.body);
    expect(act.body.recoveryCodes).toHaveLength(10);
    expect(new Set(act.body.recoveryCodes).size).toBe(10);
    expect(act.body.tokens.mfaStatus).toBe('VERIFIED');
    await h.http().get('/v1/admin/bookings').set(bearer(act.body.tokens.accessToken)).expect(200);
    // Kurtarma kodları özet olarak saklanır.
    const stored = JSON.stringify([...h.data.tables.recoveryCodes.values()]);
    for (const c of act.body.recoveryCodes) expect(stored).not.toContain(c);
    // Etkinleştirme önceki oturumları kapatır.
    await h.http().post('/v1/auth/refresh').send({ refreshToken: s.refreshToken }).expect(401);
    // İkinci kurulum 409.
    await h.http().post('/v1/auth/mfa/setup').set(bearer(act.body.tokens.accessToken)).expect(409);
  });

  it('giriş → VERIFICATION_REQUIRED; aynı kod ikinci kez reddedilir; yeni adımın kodu kabul edilir', async () => {
    h = await harness();
    const s = await staffSession(h, ['FINANCE']);
    const l = await login(s.email);
    expect(l.body.mfaStatus).toBe('VERIFICATION_REQUIRED');
    const token = l.body.accessToken as string;
    expect((await h.http().get('/v1/admin/refunds').set(bearer(token)).expect(403)).body.code).toBe(
      'MFA_REQUIRED',
    );

    const code = currentCode(h, s.secret!);
    const ok = await h
      .http()
      .post('/v1/auth/mfa/verify')
      .set(bearer(token))
      .send({ code })
      .expect(200);
    expectMatchesResponse('post', '/auth/mfa/verify', 200, ok.body);
    expect(ok.body.mfaStatus).toBe('VERIFIED');
    await h.http().get('/v1/admin/refunds').set(bearer(ok.body.accessToken)).expect(200);

    // Tekrar kullanım (aynı adım) reddedilir.
    const replay = await h
      .http()
      .post('/v1/auth/mfa/verify')
      .set(bearer(token))
      .send({ code })
      .expect(401);
    expect(replay.body.code).toBe('MFA_INVALID_CODE');
    // Eski adımın kodu da reddedilir; 30 sn sonra yeni kod geçer.
    h.clock.advance(30_000);
    await h
      .http()
      .post('/v1/auth/mfa/verify')
      .set(bearer(token))
      .send({ code: currentCode(h, s.secret!) })
      .expect(200);

    // MFA'lı refresh MFA'yı korur.
    const ref = await h
      .http()
      .post('/v1/auth/refresh')
      .send({ refreshToken: ok.body.refreshToken })
      .expect(200);
    expect(ref.body.mfaStatus).toBe('VERIFIED');
    await h.http().get('/v1/admin/refunds').set(bearer(ref.body.accessToken)).expect(200);
    // Doğrulanan MFA'sız oturum MFA'lı aileyle değiştirildi: eski refresh jetonu kapalı.
    await h.http().post('/v1/auth/refresh').send({ refreshToken: l.body.refreshToken }).expect(401);
    // MFA'sız (yeni) giriş jetonunun refresh'i MFA kazandırmaz.
    const l2 = await login(s.email);
    const plain = await h
      .http()
      .post('/v1/auth/refresh')
      .send({ refreshToken: l2.body.refreshToken })
      .expect(200);
    expect(plain.body.mfaStatus).toBe('VERIFICATION_REQUIRED');

    const audits = h.data.tables.audit.map((a) => a.action);
    expect(audits).toEqual(expect.arrayContaining(['MFA_ENABLED', 'MFA_VERIFIED', 'MFA_FAILED']));
  });

  it("kurtarma kodu tek kullanımlık; yenileme eski kodları geçersiz kılar; MFA'sız yenileme 403", async () => {
    h = await harness();
    const s = await staffSession(h, ['SUPPORT']);
    const l = await login(s.email);
    const token = l.body.accessToken as string;
    const code = s.recoveryCodes![0];
    const ok = await h
      .http()
      .post('/v1/auth/mfa/verify')
      .set(bearer(token))
      .send({ recoveryCode: code.toLowerCase().replace(/-/g, '') })
      .expect(200);
    expectMatchesResponse('post', '/auth/mfa/verify', 200, ok.body);
    expect(ok.body.recoveryCodesRemaining).toBe(9);
    const reused = await h
      .http()
      .post('/v1/auth/mfa/verify')
      .set(bearer(token))
      .send({ recoveryCode: code })
      .expect(401);
    expect(reused.body.code).toBe('MFA_INVALID_CODE');
    expect(h.data.tables.audit.some((a) => a.action === 'MFA_RECOVERY_CODE_USED')).toBe(true);

    expect(
      (await h.http().post('/v1/auth/mfa/recovery-codes').set(bearer(token)).expect(403)).body.code,
    ).toBe('MFA_REQUIRED');
    const regen = await h
      .http()
      .post('/v1/auth/mfa/recovery-codes')
      .set(bearer(ok.body.accessToken))
      .expect(200);
    expectMatchesResponse('post', '/auth/mfa/recovery-codes', 200, regen.body);
    await h
      .http()
      .post('/v1/auth/mfa/verify')
      .set(bearer(token))
      .send({ recoveryCode: s.recoveryCodes![1] })
      .expect(401);
    await h
      .http()
      .post('/v1/auth/mfa/verify')
      .set(bearer(token))
      .send({ recoveryCode: regen.body.recoveryCodes[0] })
      .expect(200);
  });

  it('müşteri MFA kuramaz; müşteri girişinde mfaStatus NOT_REQUIRED', async () => {
    h = await harness();
    const c = await register(h);
    expect((c as unknown as { mfaStatus: string }).mfaStatus).toBe('NOT_REQUIRED');
    const res = await h.http().post('/v1/auth/mfa/setup').set(bearer(c.accessToken)).expect(403);
    expectMatchesResponse('post', '/auth/mfa/setup', 403, res.body);
  });

  it('MFA denemeleri hız sınırına tabidir (429)', async () => {
    h = await harness();
    const s = await staffSession(h, ['ADMIN']);
    const token = (await login(s.email)).body.accessToken as string;
    let last = 0;
    for (let i = 0; i < 7; i++) {
      last = (
        await h.http().post('/v1/auth/mfa/verify').set(bearer(token)).send({ code: '000000' })
      ).status;
    }
    expect(last).toBe(429);
  });
});
