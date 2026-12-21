/**
 * Aşama 6a / sözleşme 0.5.0: parola sıfırlama, yaygın parola reddi, oturum yönetimi (ASVS V2.5, V2.1.7, V3.3.4)
 * ve zamanlanmış mutabakat.
 */
import { NotificationService } from '../src/modules/notifications/notification.service';
import { ReconciliationService } from '../src/modules/admin/reconciliation.service';
import {
  checkout,
  create,
  flightBooking,
  flightOffer,
  harness,
  Harness,
  paymentSession,
  register,
} from './support/booking';
import { expectMatchesRequest, expectMatchesResponse } from './support/openapi';
import { bearer, staffSession } from './support/staff';

const NEW_PASSWORD = 'mavi-bisiklet-yagmur-7';
const REASON = 'Cihaz kaybı bildirildi, güvenlik ekibi talebi 7781.';

function login(h: Harness, email: string, password: string) {
  return h.http().post('/v1/auth/login').send({ email, password });
}

/** Son PASSWORD_RESET bildiriminin (mock e-posta) gövdesindeki jeton. */
function lastResetToken(h: Harness, userId: string): string {
  const n = h.data.tables.notifications
    .filter((x) => x.userId === userId && x.template === 'PASSWORD_RESET')
    .at(-1);
  if (!n) throw new Error('sıfırlama bildirimi yok');
  const body = h.app.get(NotificationService).readBody(n);
  const m = /#token=(pr_[A-Za-z0-9_-]{43})/.exec(body.body);
  if (!m) throw new Error('bağlantıda jeton yok');
  return decodeURIComponent(m[1]);
}

describe('Hesap güvenliği (e2e)', () => {
  let h: Harness;
  afterEach(async () => h?.close());

  describe('parola sıfırlama', () => {
    it('kayıtlı olmayan e-posta da 202 alır; hiçbir kayıt/bildirim oluşmaz', async () => {
      h = await harness();
      const body = { email: 'yok@example.com' };
      expectMatchesRequest('post', '/auth/password-reset/request', body);
      await h.http().post('/v1/auth/password-reset/request').send(body).expect(202);
      await h.driver.drain();
      expect(h.data.tables.passwordResets.size).toBe(0);
      expect(h.data.tables.notifications).toHaveLength(0);
      expect(h.data.tables.outbox.size).toBe(0);
    });

    it('tek kullanımlık jetonla parola değişir, tüm oturumlar kapanır, bildirimler kaydedilir', async () => {
      h = await harness();
      const email = 'sifirla1@example.com';
      const u = await register(h, email);
      const second = await login(h, email, 'cok-gizli-parola-1').expect(200);

      await h.http().post('/v1/auth/password-reset/request').send({ email }).expect(202);
      // Jeton veritabanında yalnız özet olarak durur; outbox yükünde bağlantı şifreli.
      const [row] = [...h.data.tables.passwordResets.values()];
      expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
      expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBe(30 * 60_000);
      expect(JSON.stringify([...h.data.tables.outbox.values()])).not.toContain('pr_');
      await h.driver.drain();
      const token = lastResetToken(h, u.user.id);
      expect(JSON.stringify([...h.data.tables.passwordResets.values()])).not.toContain(token);

      // Yaygın parola reddedilir (jeton tüketilmez).
      const weak = await h
        .http()
        .post('/v1/auth/password-reset/confirm')
        .send({ token, password: 'Password2024!' })
        .expect(422);
      expectMatchesResponse('post', '/auth/password-reset/confirm', 422, weak.body);
      expect(weak.body.code).toBe('VALIDATION_ERROR');

      const body = { token, password: NEW_PASSWORD };
      expectMatchesRequest('post', '/auth/password-reset/confirm', body);
      await h.http().post('/v1/auth/password-reset/confirm').send(body).expect(204);

      // İkinci kullanım reddedilir.
      const again = await h.http().post('/v1/auth/password-reset/confirm').send(body).expect(400);
      expectMatchesResponse('post', '/auth/password-reset/confirm', 400, again.body);
      expect(again.body.code).toBe('INVALID_RESET_TOKEN');

      // Eski oturumların hepsi kapalı; eski parola geçmez, yenisi geçer.
      for (const rt of [u.refreshToken, second.body.refreshToken]) {
        await h.http().post('/v1/auth/refresh').send({ refreshToken: rt }).expect(401);
      }
      await login(h, email, 'cok-gizli-parola-1').expect(401);
      await login(h, email, NEW_PASSWORD).expect(200);

      await h.driver.drain();
      const templates = h.data.tables.notifications.map((n) => n.template);
      expect(templates).toEqual(['PASSWORD_RESET', 'PASSWORD_CHANGED']);
      expect(h.data.tables.notifications.every((n) => n.mock && n.bookingId === null)).toBe(true);
      const actions = h.data.tables.audit.map((a) => a.action);
      expect(actions).toEqual(
        expect.arrayContaining(['PASSWORD_RESET_REQUESTED', 'PASSWORD_RESET_COMPLETED']),
      );
      // Bildirim listesinde jeton görünmez (yalnız konu).
      const list = await h
        .http()
        .get('/v1/me/notifications')
        .set(bearer((await login(h, email, NEW_PASSWORD).expect(200)).body.accessToken));
      expect(JSON.stringify(list.body)).not.toContain(token);
    });

    it('süresi dolan veya yeni istekle geçersizleşen jeton reddedilir', async () => {
      h = await harness();
      const email = 'sifirla2@example.com';
      const u = await register(h, email);
      await h.http().post('/v1/auth/password-reset/request').send({ email }).expect(202);
      await h.driver.drain();
      const first = lastResetToken(h, u.user.id);
      await h.http().post('/v1/auth/password-reset/request').send({ email }).expect(202);
      await h.driver.drain();
      const second = lastResetToken(h, u.user.id);
      expect(second).not.toBe(first);
      await h
        .http()
        .post('/v1/auth/password-reset/confirm')
        .send({ token: first, password: NEW_PASSWORD })
        .expect(400);
      h.clock.advance(31 * 60_000);
      await h
        .http()
        .post('/v1/auth/password-reset/confirm')
        .send({ token: second, password: NEW_PASSWORD })
        .expect(400);
      await login(h, email, 'cok-gizli-parola-1').expect(200);
    });

    it('istek ucu e-posta başına hız sınırlıdır (429)', async () => {
      h = await harness();
      const email = 'sinir@example.com';
      for (let i = 0; i < 3; i++) {
        await h.http().post('/v1/auth/password-reset/request').send({ email }).expect(202);
      }
      const res = await h
        .http()
        .post('/v1/auth/password-reset/request')
        .send({ email })
        .expect(429);
      expectMatchesResponse('post', '/auth/password-reset/request', 429, res.body);
    });

    it('personel sıfırlamadan sonra da MFA doğrulamadan admin uçlarına giremez', async () => {
      h = await harness();
      const s = await staffSession(h, ['ADMIN']);
      await h.http().post('/v1/auth/password-reset/request').send({ email: s.email }).expect(202);
      await h.driver.drain();
      await h
        .http()
        .post('/v1/auth/password-reset/confirm')
        .send({ token: lastResetToken(h, s.userId), password: NEW_PASSWORD })
        .expect(204);
      // Eski MFA'lı oturum kapandı: erişim jetonu süresini beklemeden reddedilir.
      const old = await h.http().get('/v1/admin/providers').set(bearer(s.token)).expect(401);
      expect(old.body.code).toBe('SESSION_REVOKED');
      const l = await login(h, s.email, NEW_PASSWORD).expect(200);
      expect(l.body.mfaStatus).toBe('VERIFICATION_REQUIRED');
      const res = await h
        .http()
        .get('/v1/admin/providers')
        .set(bearer(l.body.accessToken))
        .expect(403);
      expect(res.body.code).toBe('MFA_REQUIRED');
    });
  });

  it('kayıtta yaygın parola 422 ile reddedilir', async () => {
    h = await harness();
    const res = await h
      .http()
      .post('/v1/auth/register')
      .send({
        email: 'yaygin@example.com',
        password: 'qwerty123456',
        fullName: 'Deneme Kullanıcı',
        kvkkConsent: true,
      })
      .expect(422);
    expectMatchesResponse('post', '/auth/register', 422, res.body);
    expect(JSON.stringify(res.body)).toMatch(/yaygın/);
  });

  describe('oturum yönetimi', () => {
    it('kendi oturumlarını listeler, diğerlerini ve tek oturumu kapatır', async () => {
      h = await harness();
      const email = 'oturum@example.com';
      const a = await register(h, email);
      const b = (await login(h, email, 'cok-gizli-parola-1').expect(200)).body;
      h.clock.advance(1000);
      const c = (await login(h, email, 'cok-gizli-parola-1').expect(200)).body;

      const list = await h.http().get('/v1/me/sessions').set(bearer(c.accessToken)).expect(200);
      expectMatchesResponse('get', '/me/sessions', 200, list.body);
      expect(list.body.items).toHaveLength(3);
      expect(list.body.items.filter((s: { current: boolean }) => s.current)).toHaveLength(1);
      expect(list.body.items[0].current).toBe(true); // en son kullanılan

      // Tek oturum (b) kapatılır.
      const bId = list.body.items.find(
        (s: { id: string; current: boolean }) => !s.current && s.id !== list.body.items[2]?.id,
      )?.id as string;
      await h.http().delete(`/v1/me/sessions/${bId}`).set(bearer(c.accessToken)).expect(204);
      await h.http().delete(`/v1/me/sessions/${bId}`).set(bearer(c.accessToken)).expect(404);
      await h.http().delete('/v1/me/sessions/gecersiz').set(bearer(c.accessToken)).expect(422);

      // Diğerleri kapatılır; geçerli oturum açık kalır.
      const others = await h
        .http()
        .post('/v1/me/sessions/revoke-others')
        .set(bearer(c.accessToken))
        .expect(200);
      expectMatchesResponse('post', '/me/sessions/revoke-others', 200, others.body);
      expect(others.body.revoked).toBe(1);
      for (const rt of [a.refreshToken, b.refreshToken]) {
        await h.http().post('/v1/auth/refresh').send({ refreshToken: rt }).expect(401);
      }
      await h.http().post('/v1/auth/refresh').send({ refreshToken: c.refreshToken }).expect(200);
      const actions = h.data.tables.audit.map((x) => x.action);
      expect(actions).toEqual(
        expect.arrayContaining(['SESSION_REVOKED', 'SESSIONS_REVOKED_OTHERS']),
      );
    });

    it('başka kullanıcının oturumu kapatılamaz (404)', async () => {
      h = await harness();
      const a = await register(h);
      const b = await register(h);
      const bSessions = await h
        .http()
        .get('/v1/me/sessions')
        .set(bearer(b.accessToken))
        .expect(200);
      await h
        .http()
        .delete(`/v1/me/sessions/${bSessions.body.items[0].id}`)
        .set(bearer(a.accessToken))
        .expect(404);
      await h.http().post('/v1/auth/refresh').send({ refreshToken: b.refreshToken }).expect(200);
    });

    it('personel kendi oturumunu kapatınca erişim jetonu admin uçlarında hemen 401 SESSION_REVOKED', async () => {
      h = await harness();
      const s = await staffSession(h, ['SUPPORT']);
      await h.http().get('/v1/admin/providers').set(bearer(s.token)).expect(200);
      const list = await h.http().get('/v1/me/sessions').set(bearer(s.token)).expect(200);
      // MFA etkinleştirme önceki oturumları kapattı: tek (MFA'lı) oturum.
      expect(list.body.items).toHaveLength(1);
      expect(list.body.items[0]).toMatchObject({ current: true, mfa: true });
      await h
        .http()
        .delete(`/v1/me/sessions/${list.body.items[0].id}`)
        .set(bearer(s.token))
        .expect(204);
      const res = await h.http().get('/v1/admin/providers').set(bearer(s.token)).expect(401);
      expectMatchesResponse('get', '/admin/providers', 401, res.body);
      expect(res.body.code).toBe('SESSION_REVOKED');
      const denied = h.data.tables.audit.filter((a) => a.action === 'ADMIN_ACCESS_DENIED');
      expect(denied.map((a) => (a.data as { reason: string }).reason)).toEqual(['SESSION_REVOKED']);
    });

    it('ADMIN başka personelin oturumlarını listeler ve gerekçeyle kapatır (denetim kaydı)', async () => {
      h = await harness();
      const admin = await staffSession(h, ['ADMIN']);
      const ops = await staffSession(h, ['OPERATIONS']);
      await h.http().get('/v1/admin/manual-review').set(bearer(ops.token)).expect(200);

      const url = `/v1/admin/staff/${ops.userId}/sessions`;
      const list = await h.http().get(url).set(bearer(admin.token)).expect(200);
      expectMatchesResponse('get', '/admin/staff/{userId}/sessions', 200, list.body);
      expect(list.body.items).toHaveLength(1);
      expect(list.body.items[0].current).toBe(false);

      // Gerekçesiz istek reddedilir.
      await h.http().post(`${url}/revoke`).set(bearer(admin.token)).send({}).expect(422);
      const body = { reason: REASON };
      expectMatchesRequest('post', '/admin/staff/{userId}/sessions/revoke', body);
      const res = await h
        .http()
        .post(`${url}/revoke`)
        .set(bearer(admin.token))
        .send(body)
        .expect(200);
      expectMatchesResponse('post', '/admin/staff/{userId}/sessions/revoke', 200, res.body);
      expect(res.body.revoked).toBe(1);

      const denied = await h
        .http()
        .get('/v1/admin/manual-review')
        .set(bearer(ops.token))
        .expect(401);
      expect(denied.body.code).toBe('SESSION_REVOKED');
      await h.http().post('/v1/auth/refresh').send({ refreshToken: ops.refreshToken }).expect(401);
      const audit = h.data.tables.audit.find((a) => a.action === 'STAFF_SESSIONS_REVOKED');
      expect(audit).toMatchObject({
        actorType: 'STAFF',
        actorId: admin.userId,
        entityType: 'user',
        entityId: ops.userId,
        data: { reason: REASON, revokedSessions: 1 },
      });
      // Müşteri hesabı hedef olamaz.
      const customer = await register(h);
      await h
        .http()
        .get(`/v1/admin/staff/${customer.user.id}/sessions`)
        .set(bearer(admin.token))
        .expect(404);
    });
  });

  describe('zamanlanmış mutabakat', () => {
    it('temiz çalışma özet kaydı, uyuşmazlık uyarı kaydı yazar', async () => {
      h = await harness();
      const recon = h.app.get(ReconciliationService);
      const clean = await recon.runScheduled();
      expect(clean).toMatchObject({ mismatches: 0, high: 0 });
      expect(h.data.tables.audit.map((a) => a.action)).toEqual(['RECONCILIATION_COMPLETED']);

      // Ödemesi alınmış rezervasyonu kapalı duruma zorla: kapanmış rezervasyonda tahsilat.
      const res = await create(h, flightBooking(await flightOffer(h))).expect(201);
      const auth = { guest: res.body.guestAccessToken as string };
      const ps = await paymentSession(h, res.body.id, auth).expect(201);
      await checkout(h, ps.body.id, 'success').expect(303);
      await h.driver.drain();
      const b = (await h.data.tx((r) => r.findBooking(res.body.id)))!;
      expect(b.status).toBe('FULFILLED');
      await h.data.tx((r) => r.updateBooking(b.id, b.version, { status: 'FAILED' }));

      h.clock.advance(60_000);
      const run = await recon.runScheduled();
      expect(run.mismatches).toBeGreaterThan(0);
      const alerts = h.data.tables.audit.filter((a) => a.action === 'RECONCILIATION_ALERT');
      expect(alerts[0]).toMatchObject({
        actorType: 'SYSTEM',
        actorId: 'reconciliation',
        entityType: 'booking',
        entityId: b.id,
        data: expect.objectContaining({ runId: run.runId, kind: 'CAPTURED_ON_CLOSED_BOOKING' }),
      });
      const summary = h.data.tables.audit.filter((a) => a.action === 'RECONCILIATION_COMPLETED');
      expect(summary.at(-1)!.data).toMatchObject({ mismatches: run.mismatches, high: run.high });

      // ADMIN denetim sorgusunda entityType=reconciliation ile bulunur.
      const admin = await staffSession(h, ['ADMIN']);
      const q = await h
        .http()
        .get('/v1/admin/audit-events?entityType=reconciliation')
        .set(bearer(admin.token))
        .expect(200);
      expect(q.body.items).toHaveLength(2);
    });
  });
});
