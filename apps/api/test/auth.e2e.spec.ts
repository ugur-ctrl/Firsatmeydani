/** Kimlik uçları (e2e): kayıt, giriş, yenileme rotasyonu, yeniden kullanım tespiti, rate limit, /me. */
import { harness, Harness, register } from './support/booking';
import { expectMatchesRequest, expectMatchesResponse } from './support/openapi';

describe('Kimlik (e2e)', () => {
  let h: Harness;
  beforeEach(async () => {
    h = await harness();
  });
  afterEach(async () => h.close());

  const body = {
    email: 'Kullanici@Example.com',
    password: 'cok-gizli-parola-1',
    fullName: 'Zeynep Kaya',
    phone: '+905321112233',
    kvkkConsent: true,
  };

  it('kayıt → giriş → /me; parola ve PII düz metin saklanmaz', async () => {
    expectMatchesRequest('post', '/auth/register', body);
    const reg = await h.http().post('/v1/auth/register').send(body).expect(201);
    expectMatchesResponse('post', '/auth/register', 201, reg.body);
    expect(reg.body).toMatchObject({
      expiresIn: 900,
      user: { email: 'kullanici@example.com', roles: ['CUSTOMER'] },
    });
    const [row] = [...h.data.tables.users.values()];
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
    expect(JSON.stringify(row)).not.toMatch(/Zeynep|5321112233|cok-gizli/);

    await h.http().post('/v1/auth/register').send(body).expect(409);
    const bad = await h
      .http()
      .post('/v1/auth/register')
      .send({ ...body, kvkkConsent: false })
      .expect(422);
    expectMatchesResponse('post', '/auth/register', 422, bad.body);

    const login = await h
      .http()
      .post('/v1/auth/login')
      .send({ email: 'kullanici@example.com', password: body.password })
      .expect(200);
    expectMatchesResponse('post', '/auth/login', 200, login.body);
    const me = await h
      .http()
      .get('/v1/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expectMatchesResponse('get', '/me', 200, me.body);
    expect(me.body).toMatchObject({ fullName: 'Zeynep Kaya', phone: '+905321112233' });

    const wrong = await h
      .http()
      .post('/v1/auth/login')
      .send({ email: body.email, password: 'yanlis-parola' })
      .expect(401);
    expectMatchesResponse('post', '/auth/login', 401, wrong.body);
    const none = await h
      .http()
      .post('/v1/auth/login')
      .send({ email: 'yok@example.com', password: 'x' })
      .expect(401);
    expect(none.body.code).toBe(wrong.body.code); // kullanıcı varlığı sızmaz
  });

  it('erişim jetonu 15 dk sonra geçersiz', async () => {
    const reg = await register(h);
    h.clock.advance(15 * 60_000 + 10_000);
    const r = await h
      .http()
      .get('/v1/me')
      .set('Authorization', `Bearer ${reg.accessToken}`)
      .expect(401);
    expectMatchesResponse('get', '/me', 401, r.body);
  });

  it('refresh rotasyonu; eski jetonun yeniden kullanımı tüm aileyi iptal eder', async () => {
    const reg = await register(h);
    const r1 = await h
      .http()
      .post('/v1/auth/refresh')
      .send({ refreshToken: reg.refreshToken })
      .expect(200);
    expectMatchesResponse('post', '/auth/refresh', 200, r1.body);
    expect(r1.body.refreshToken).not.toBe(reg.refreshToken);
    const reuse = await h
      .http()
      .post('/v1/auth/refresh')
      .send({ refreshToken: reg.refreshToken })
      .expect(401);
    expectMatchesResponse('post', '/auth/refresh', 401, reuse.body);
    expect(reuse.body.code).toBe('REFRESH_TOKEN_REUSED');
    // Yeni (meşru) jeton da artık geçersiz.
    const after = await h
      .http()
      .post('/v1/auth/refresh')
      .send({ refreshToken: r1.body.refreshToken })
      .expect(401);
    expect(after.body.code).toBe('REFRESH_TOKEN_REUSED');
    expect([...h.data.tables.audit].some((a) => a.action === 'REFRESH_TOKEN_REUSE_DETECTED')).toBe(
      true,
    );
  });

  it('logout refresh ailesini iptal eder', async () => {
    const reg = await register(h);
    await h
      .http()
      .post('/v1/auth/logout')
      .set('Authorization', `Bearer ${reg.accessToken}`)
      .send({ refreshToken: reg.refreshToken })
      .expect(204);
    await h.http().post('/v1/auth/refresh').send({ refreshToken: reg.refreshToken }).expect(401);
    await h.http().post('/v1/auth/logout').send({ refreshToken: reg.refreshToken }).expect(401);
  });

  it('giriş denemeleri e-posta başına sınırlanır (429 + Retry-After)', async () => {
    await register(h, 'hedef@example.com');
    for (let i = 0; i < 5; i++) {
      await h
        .http()
        .post('/v1/auth/login')
        .send({ email: 'hedef@example.com', password: 'yanlis' })
        .expect(401);
    }
    const r = await h
      .http()
      .post('/v1/auth/login')
      .send({ email: 'hedef@example.com', password: 'yanlis' })
      .expect(429);
    expectMatchesResponse('post', '/auth/login', 429, r.body);
    expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
    h.clock.advance(61_000);
    await h
      .http()
      .post('/v1/auth/login')
      .send({ email: 'hedef@example.com', password: 'yanlis' })
      .expect(401);
  });
});
