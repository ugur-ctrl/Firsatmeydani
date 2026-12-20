// Personel paneli (backoffice) uçtan uca akışı — Playwright, Expo web paketi + GERÇEK API.
//
// Ön koşul (ayrıntı: docs/EKRAN_AKISI.md "Personel paneli"):
//  - API çalışıyor (E2E_API_URL, varsayılan http://localhost:3100/v1), web paketi sunuluyor (E2E_WEB_URL).
//  - Kök .env yüklü: `set -a && . ./.env && set +a` (staff:create ve test verisi kurulumu DATABASE_URL kullanır).
//  - PostgreSQL docker konteynerinde (E2E_PG_CONTAINER, varsayılan firsatmeydani-postgres-1).
//
// Akış (her genişlikte, yeni test personeliyle):
//  1) Test verisi: misafir rezervasyonu + sandbox ödeme (gerçek API) → tahsil edildikten sonra rezervasyon
//     SQL ile REQUIRES_MANUAL_REVIEW'a alınır (yalnız yerel test veritabanında; sağlayıcı zaman aşımının
//     taklidi — API'de canlı ortamda bunu tetikleyen bir uç yoktur).
//  2) staff:create ile OPERATIONS ve FINANCE hesapları (ayrılmış test alan adı example.test).
//  3) Operasyon: giriş → MFA kurulumu (QR + gizli anahtar; TOTP testte hesaplanır) → kurtarma kodları →
//     manuel inceleme kuyruğu → rezervasyon ayrıntısı (maskeli kişisel veri) → çözüm (gerekçe ≥10) →
//     iade talebi → iadeler listesinde kendi talebi için onay düğmesi YOK (dört göz).
//  4) Finans: giriş → MFA kurulumu → iadeler (varsayılan açık filtre) → onay → mutabakat raporu.
//  5) Masaüstünde ek olarak Yönetici: açık kişisel veri ve denetim kayıtları.
//
// Çıktı: docs/ekran-goruntuleri/backoffice-{320,masaustu}-NN-*.png
import { execFileSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../../..');
const OUT = path.join(ROOT, 'docs/ekran-goruntuleri');
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:8091';
const API = process.env.E2E_API_URL ?? 'http://localhost:3100/v1';
const SHOTS = process.env.E2E_SHOTS !== '0';
const PG = process.env.E2E_PG_CONTAINER ?? 'firsatmeydani-postgres-1';

const fail = (msg) => {
  throw new Error(`E2E backoffice: ${msg}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- TOTP (RFC 6238: SHA-1, 30 sn, 6 hane) — doğrulayıcı uygulamanın yaptığını test yapar.
function base32Decode(s) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of s.replace(/=+$/, '').toUpperCase()) {
    const v = alphabet.indexOf(c);
    if (v < 0) continue;
    bits += v.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}
function totp(secret, at = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const h = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  const n = ((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).toString();
  return n.padStart(6, '0');
}

// --- Test verisi
function createStaff(role, name) {
  const email = `e2e.${role.toLowerCase()}.${Date.now()}@example.test`;
  const out = execFileSync(
    'pnpm',
    [
      '--silent',
      '--filter',
      '@firsatmeydani/api',
      'staff:create',
      '--email',
      email,
      '--role',
      role,
      '--name',
      name,
    ],
    { cwd: ROOT, env: process.env, encoding: 'utf8' },
  );
  const m = /parola[^:]*:\s*(\S+)/i.exec(out);
  if (!m) fail(`staff:create çıktısında parola yok (${role})`);
  return { email, password: m[1], role };
}

function psql(sql) {
  const url = new URL(process.env.DATABASE_URL ?? fail('DATABASE_URL yok: kök .env yüklenmeli'));
  const db = url.pathname.slice(1);
  if (!/_mobile$|_test$|_e2e$/.test(db))
    fail(`test verisi yalnız yerel test veritabanına yazılır (${db})`);
  return execFileSync(
    'docker',
    [
      'exec',
      '-i',
      PG,
      'psql',
      '-U',
      decodeURIComponent(url.username),
      '-d',
      db,
      '-v',
      'ON_ERROR_STOP=1',
      '-qAt',
    ],
    { input: sql, encoding: 'utf8' },
  ).trim();
}

async function api(method, p, { body, headers = {} } = {}) {
  const res = await fetch(`${API}${p}`, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* HTML (checkout) */
  }
  return { status: res.status, json };
}

/** Tahsil edilmiş bir misafir uçuş rezervasyonu → REQUIRES_MANUAL_REVIEW. */
async function seedManualReviewBooking() {
  const day = new Date(Date.now() + 12 * 86_400_000).toISOString().slice(0, 10);
  for (let attempt = 1; attempt <= 5; attempt++) {
    const search = await api('POST', '/search/flights', {
      body: { origin: 'IST', destination: 'AYT', departureDate: day, passengers: { adults: 1 } },
    });
    if (search.status !== 200) fail(`arama ${search.status}`);
    const offer = search.json.results[attempt % search.json.results.length];
    const created = await api('POST', '/bookings', {
      headers: { 'Idempotency-Key': randomUUID() },
      body: {
        offerId: offer.offerId,
        travellers: [
          {
            type: 'ADT',
            firstName: 'Deneme',
            lastName: 'Yolcu',
            birthDate: '1990-05-17',
            nationalId: '10000000146',
          },
        ],
        contact: { email: 'deneme.yolcu@example.com', phone: '+905551112233' },
      },
    });
    if (created.status !== 201) continue;
    const id = created.json.id;
    const guest = { 'X-Guest-Access-Token': created.json.guestAccessToken };
    let b = created.json;
    for (
      let i = 0;
      i < 30 &&
      !['AWAITING_PAYMENT', 'PRICE_CHANGED', 'BOOKING_FAILED', 'FAILED'].includes(b.status);
      i++
    ) {
      await sleep(500);
      b = (await api('GET', `/bookings/${id}`, { headers: guest })).json;
    }
    if (b.status === 'PRICE_CHANGED') {
      await api('POST', `/bookings/${id}/accept-price`, {
        headers: { ...guest, 'Idempotency-Key': randomUUID() },
        body: { acceptedTotal: b.total },
      });
      b = (await api('GET', `/bookings/${id}`, { headers: guest })).json;
    }
    if (b.status !== 'AWAITING_PAYMENT') continue;
    const ps = await api('POST', `/bookings/${id}/payment-session`, {
      headers: { ...guest, 'Idempotency-Key': randomUUID() },
      body: { returnUrl: `${WEB}/` },
    });
    if (ps.status !== 201) continue;
    const co = await fetch(`${API}/sandbox/checkout/${ps.json.id}`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'outcome=success',
      redirect: 'manual',
    });
    if (co.status !== 303) continue;
    for (let i = 0; i < 60; i++) {
      await sleep(500);
      b = (await api('GET', `/bookings/${id}`, { headers: guest })).json;
      if (['CAPTURED', 'FULFILLED'].includes(b.status) || /FAIL|MANUAL/.test(b.status)) break;
    }
    if (!['CAPTURED', 'FULFILLED'].includes(b.status)) continue;
    psql(`
      UPDATE booking SET status = 'REQUIRES_MANUAL_REVIEW', version = version + 1, updated_at = now()
        WHERE id = '${id}' AND status = '${b.status}';
      INSERT INTO booking_transition (id, booking_id, from_status, to_status, actor, reason, note, at)
        VALUES ('btr_e2e_${randomUUID().replace(/-/g, '').slice(0, 20)}', '${id}', '${b.status}',
                'REQUIRES_MANUAL_REVIEW', 'SYSTEM', 'E2E_TEST_DATA', 'Uçtan uca test verisi', now());
    `);
    return { id, from: b.status, total: b.total };
  }
  return fail('tahsil edilmiş test rezervasyonu oluşturulamadı');
}

// --- Tarayıcı akışı
async function run(width, label) {
  const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM || undefined });
  const context = await browser.newContext({
    viewport: { width, height: width < 600 ? 780 : 900 },
    deviceScaleFactor: 2,
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let n = 0;
  const shot = async (name) => {
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (overflow > 0) fail(`${label} ${name}: yatay taşma ${overflow}px`);
    if (SHOTS) {
      n += 1;
      const file = path.join(OUT, `backoffice-${label}-${String(n).padStart(2, '0')}-${name}.png`);
      await page.screenshot({ path: file, fullPage: true });
    }
  };
  const byId = (id) => page.locator(`[data-testid="${id}"]:visible`).first();

  /** Giriş + ilk MFA kurulumu; kurtarma kodları ekranını doğrular. */
  const signInWithSetup = async (staff, shots) => {
    await page.goto(`${WEB}/personel`);
    await byId('personel-giris').waitFor();
    if (await page.evaluate(() => document.documentElement.lang !== 'tr'))
      fail('html lang="tr" değil');
    await byId('personel-eposta').fill(staff.email);
    await byId('personel-parola').fill(staff.password);
    if (shots) await shot('giris');
    await byId('personel-giris-gonder').click();
    await byId('mfa-kurulum').waitFor();
    await byId('mfa-kurulum-baslat').click();
    await byId('mfa-qr').waitFor();
    const secret = (await byId('mfa-gizli-anahtar').innerText()).trim();
    // Gizli anahtar istemcide QR'a çevrilir: hiçbir dış QR servisine istek gitmemeli (aşağıda denetlenir).
    if (shots) await shot('mfa-kurulum');
    staff.setupStep = Math.floor(Date.now() / 30000);
    await byId('mfa-kod').fill(totp(secret));
    await byId('mfa-etkinlestir').click();
    await byId('mfa-kurtarma-kodlari').waitFor();
    const codes = await page.locator('[data-testid="mfa-kurtarma-kodu"]:visible').allInnerTexts();
    if (codes.length !== 10) fail(`10 kurtarma kodu bekleniyordu, ${codes.length}`);
    if (shots) await shot('kurtarma-kodlari');
    staff.secret = secret;
    staff.codes = codes.map((c) => c.trim());
    await byId('mfa-kodlari-kaydettim').click();
    await byId('personel-panel').waitFor();
    // Personel jetonu kalıcı depoda olmamalı.
    const stored = await page.evaluate(() =>
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    );
    if (/eyJ|rt_/.test(stored)) fail('personel jetonu tarayıcı deposunda bulundu');
  };
  const signOut = async () => {
    await byId('personel-cikis').click();
    await byId('personel-giris').waitFor();
  };
  const external = [];
  page.on('request', (r) => {
    const host = new URL(r.url()).hostname;
    if (!['localhost', '127.0.0.1'].includes(host)) external.push(r.url());
  });

  try {
    const booking = await seedManualReviewBooking();
    const ops = createStaff('OPERATIONS', 'Test Operasyon');
    const fin = createStaff('FINANCE', 'Test Finans');

    // 3) Operasyon
    await signInWithSetup(ops, true);
    await shot('panel');
    await byId('nav-inceleme').click();
    await byId('personel-inceleme').waitFor();
    await byId(`personel-rezervasyon-${booking.id}`).waitFor();
    await shot('inceleme-kuyrugu');
    await byId(`personel-rezervasyon-${booking.id}`).click();
    await byId('cozum-formu').waitFor();
    await byId('pii-maskeli').waitFor();
    if ((await byId('pii-eposta').innerText()).includes('deneme.yolcu@'))
      fail('OPERATIONS e-postayı açık gördü');
    // Kısa gerekçe istemcide reddedilir.
    await byId(`cozum-hedef-${booking.from}`).click();
    await byId('cozum-gerekce').fill('kısa');
    await byId('cozum-gonder').click();
    await page.getByText('Gerekçe en az 10 karakter olmalı.').first().waitFor();
    await byId('cozum-gerekce').fill(
      'Sağlayıcı ve ödeme kayıtları kontrol edildi; bilet düzenlenmiş.',
    );
    await shot('rezervasyon-cozum');
    await byId('cozum-gonder').click();
    await byId('cozum-tamam').waitFor();
    // İade talebi (dört göz: talep eden onaylayamaz)
    await byId('iade-talebi-formu').waitFor();
    await byId('iade-tutar').fill('100,00');
    await byId('iade-neden-GOODWILL').click();
    await byId('iade-not').fill('Müşteriye gönül alma iadesi; vardiya şefi bilgilendirildi.');
    await shot('iade-talebi');
    await byId('iade-talebi-gonder').click();
    await byId('iade-talebi-tamam').waitFor();
    // Tam sayfa yükleme: bellekteki personel oturumu biter; yeniden giriş MFA doğrulaması ister.
    await page.goto(`${WEB}/personel`);
    await signInAgain(ops, 'totp', true);
    await byId('nav-iadeler').click();
    await byId('personel-iadeler').waitFor();
    const ownCard = page
      .locator('[data-testid^="iade-kart-"]:visible', { hasText: booking.id })
      .first();
    await ownCard.waitFor();
    await ownCard.locator('[data-testid="iade-dort-goz"]').waitFor();
    if (await ownCard.locator('[data-testid^="iade-onayla-"]').count())
      fail('talep eden onay düğmesini gördü');
    await shot('iadeler-dort-goz');
    await signOut();

    // 4) Finans
    await signInWithSetup(fin, false);
    await byId('nav-iadeler').click();
    await byId('personel-iadeler').waitFor();
    const card = page
      .locator('[data-testid^="iade-kart-"]:visible', { hasText: booking.id })
      .first();
    await card.waitFor();
    await card
      .locator('[data-testid^="iade-karar-not-"]')
      .fill('Talep incelendi; tutar ve gerekçe uygun.');
    await shot('iade-onay');
    await card.locator('[data-testid^="iade-onayla-"]').click();
    await card.locator('[data-testid="iade-karar-tamam"]').waitFor();
    await shot('iade-onaylandi');
    // Kurtarma koduyla yeniden giriş (tam yükleme sonrası)
    await page.goto(`${WEB}/personel`);
    await signInAgain(fin, 'recovery', false);
    await byId('nav-mutabakat').click();
    await byId('personel-mutabakat').waitFor();
    await byId('mutabakat-getir').click();
    await byId('mutabakat-rapor').waitFor();
    await shot('mutabakat');
    await signOut();

    // 5) Yönetici (masaüstü): açık kişisel veri (denetlenir) ve salt okunur denetim kayıtları
    if (width >= 600) {
      const admin = createStaff('ADMIN', 'Test Yonetici');
      await signInWithSetup(admin, false);
      await byId('nav-rezervasyonlar').click();
      await byId('personel-arama').fill(booking.id);
      await byId('personel-arama').press('Enter');
      await byId(`personel-rezervasyon-${booking.id}`).click();
      await byId('pii-acik').waitFor();
      if (!(await byId('pii-eposta').innerText()).includes('deneme.yolcu@example.com'))
        fail('ADMIN açık e-postayı görmedi');
      await shot('yonetici-acik-kisisel-veri');
      await byId('personel-geri').click();
      await byId('nav-denetim').click();
      await byId('personel-denetim').waitFor();
      await page.getByText('PII_VIEWED').first().waitFor();
      await shot('denetim-kayitlari');
    }
    if (external.length) fail(`dış istek yapıldı: ${external.join(', ')}`);
    if (errors.length) fail(`sayfa hataları: ${errors.join(' | ')}`);
  } catch (err) {
    const dir = path.resolve(here, 'sonuclar');
    await mkdir(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, `hata-backoffice-${label}.png`) }).catch(() => {});
    console.error(
      `--- backoffice ${label} hata anı: ${page.url()}\n${(await page.innerText('body').catch(() => '')).slice(0, 1500)}`,
    );
    throw err;
  } finally {
    await browser.close();
  }

  /** Yeniden giriş: TOTP (kurulumdaki adım tekrar kabul edilmez → sonraki 30 sn adımı) ya da kurtarma kodu. */
  async function signInAgain(staff, via, shots) {
    await byId('personel-giris').waitFor();
    await byId('personel-eposta').fill(staff.email);
    await byId('personel-parola').fill(staff.password);
    await byId('personel-giris-gonder').click();
    await byId('mfa-dogrulama').waitFor();
    if (via === 'totp') {
      while (Math.floor(Date.now() / 30000) <= staff.setupStep) await sleep(500);
      await byId('mfa-kod').fill(totp(staff.secret));
    } else {
      await byId('mfa-kurtarma-gecis').click();
      await byId('mfa-kod').fill(staff.codes[0]);
    }
    if (shots) await shot('mfa-dogrulama');
    await byId('mfa-dogrula').click();
    await byId('personel-panel').waitFor();
  }
}

await mkdir(OUT, { recursive: true });
for (const [width, label] of [
  [320, '320'],
  [1280, 'masaustu'],
]) {
  await run(width, label);
  console.log(`backoffice ${label}: tamam`);
}
