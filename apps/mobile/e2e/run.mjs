// Uçtan uca akış (Playwright, Expo web dışa aktarımı üzerinde). İki kip (E2E_MODE):
//  mock (varsayılan): rezervasyon/ödeme cihaz içi mock katmandan (paket EXPO_PUBLIC_BOOKING_API=mock ile
//    üretilmiş olmalı); fiyat iki kez değişir, uygulama içi sandbox sayfasında ödeme.
//  live: her şey gerçek API'den (paket EXPO_PUBLIC_BOOKING_API=live ile üretilmiş olmalı); üye kaydı,
//    fiyat değişirse onay, API'nin gerçek sandbox checkout sayfası (303 ile dönüş), isConfirmed, iptal talebi
//    ve bildirimler. Fiyat değişimi live'da mock sağlayıcının olasılığına bağlıdır (realistic: ~%15).
//  sunucusuz: TestFlight iç test sürümü; mock akışın aynısı, API'siz (paket EXPO_PUBLIC_CATALOG_API=mock ile).
// Arama/teklif verisi mock ve live kiplerinde GERÇEK API'den (mock sağlayıcılar). Uygulamada kart alanı yoktur.
//
// Ön koşul: API çalışıyor (E2E_API_URL, varsayılan http://localhost:3100/v1) ve web paketi
// `EXPO_PUBLIC_API_URL=<aynı adres> pnpm build` ile üretilip `pnpm serve:web` ile sunuluyor
// (E2E_WEB_URL, varsayılan http://localhost:8091).
//
// Çıktı: docs/ekran-goruntuleri/[live-]{320,masaustu}-NN-*.png (deviceScaleFactor 2); mock kipte ayrıca koyu
// tema 320 px (koyu-320-NN-*.png, FG-09). Hata anı: e2e/sonuclar/ (git dışı; CI'da artifact).
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../docs/ekran-goruntuleri');
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:8091';
const API = process.env.E2E_API_URL ?? 'http://localhost:3100/v1';
const SHOTS = process.env.E2E_SHOTS !== '0';
const MODE = process.env.E2E_MODE ?? 'mock';
if (!['mock', 'live', 'sunucusuz'].includes(MODE))
  throw new Error(`E2E_MODE yalnız mock|live|sunucusuz olabilir: ${MODE}`);
const LIVE = MODE === 'live';
/** sunucusuz: paket EXPO_PUBLIC_CATALOG_API=mock ile üretilmiş; web sunucusu dışında hiçbir istek olmamalı. */
const SERVERLESS = MODE === 'sunucusuz';
/** live: koşu boyunca tek üye hesabı (ilk genişlikte kayıt, sonra giriş). */
let account = null;

const fail = (msg) => {
  throw new Error(`E2E: ${msg}`);
};

function addDaysIso(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const todayTR = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

/** Doğrulanmış fırsat içeren bir IST→AYT tarihi bul (yoksa bir hafta sonrası). */
async function pickDate() {
  if (process.env.E2E_DATE) return process.env.E2E_DATE;
  const start = todayTR();
  if (SERVERLESS) return addDaysIso(start, 7);
  for (let i = 5; i <= 20; i++) {
    const departureDate = addDaysIso(start, i);
    const res = await fetch(`${API}/search/flights`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        origin: 'IST',
        destination: 'AYT',
        departureDate,
        passengers: { adults: 1 },
      }),
    });
    if (!res.ok) fail(`API araması başarısız (${res.status}). API çalışıyor mu? ${API}`);
    const body = await res.json();
    if (body.results.some((r) => r.deal.verifiedDeal === true)) return departureDate;
  }
  return addDaysIso(start, 7);
}

async function run(width, label, date, colorScheme = 'light') {
  const browser = await chromium.launch({
    executablePath: process.env.E2E_CHROMIUM || undefined,
  });
  const context = await browser.newContext({
    viewport: { width, height: width < 600 ? 780 : 900 },
    deviceScaleFactor: 2,
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    colorScheme,
  });
  // Mock senaryo: fiyat iki kez değişir (PRICE_CHANGED + PRICE_CHANGED_AGAIN), durum adımları hızlı.
  await context.addInitScript(() => {
    localStorage.setItem(
      'fm.mock.settings.v1',
      JSON.stringify({ priceChange: 'force_twice', stepMs: 700, lateConfirmMs: 4000 }),
    );
  });
  // Sahte ses tanıma: gerçek mikrofon ve dış hizmet kullanılmaz; başlatma sayısı onay sırasını sınar.
  await context.addInitScript(() => {
    window.fmSpeechStarts = 0;
    window.webkitSpeechRecognition = class extends EventTarget {
      start() {
        window.fmSpeechStarts += 1;
        setTimeout(() => {
          const alt = Object.assign([{ transcript: 'tek yön, tek başıma', confidence: 1 }], {
            isFinal: true,
          });
          this.dispatchEvent(
            Object.assign(new Event('result'), { resultIndex: 0, results: [alt] }),
          );
          this.dispatchEvent(new Event('end'));
        }, 300);
      }
      stop() {}
      abort() {}
    };
  });
  const outside = [];
  if (SERVERLESS)
    await context.route(
      (u) => u.origin !== WEB && u.protocol.startsWith('http'),
      (route) => {
        outside.push(route.request().url());
        return route.abort();
      },
    );
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let n = 0;
  let priceChanges = 0;
  const shot = async (name) => {
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    if (overflow > 0) fail(`${label} ${name}: yatay taşma ${overflow}px`);
    if (SHOTS) {
      n += 1;
      const prefix = LIVE ? `live-${label}` : label;
      const file = path.join(OUT, `${prefix}-${String(n).padStart(2, '0')}-${name}.png`);
      await page.screenshot({ path: file, fullPage: true });
    }
  };
  // Yığın gezgini önceki ekranları gizli olarak bağlı tutar; yalnız görünür öğeyi hedefle.
  const byId = (id) => page.locator(`[data-testid="${id}"]:visible`).first();
  const noCardFields = async () => {
    const count = await page
      .locator(
        'input[autocomplete^="cc-"], input[name*="card" i], input[aria-label*="kart" i], input[placeholder*="kart" i]',
      )
      .count();
    if (count) fail('uygulamada kart alanı bulundu');
  };

  try {
    if (LIVE) {
      // 0) Üye kaydı (ilk genişlik) / girişi (sonraki): gerçek API /auth/register ve /auth/login.
      //    Kayıt hız sınırlıdır (10/10 dk), bu yüzden koşu başına tek hesap açılır. Ödeme dönüşü tam
      //    sayfa yüklemedir: oturum yenileme jetonuyla geri gelmeli ve üye rezervasyonu okunabilmeli.
      if (!account) {
        account = { email: `e2e.${Date.now()}@example.com`, password: 'e2e-parola-12345' };
        await page.goto(`${WEB}/hesap/kayit`);
        const form = page.locator('[data-testid="kayit"]:visible');
        await form.waitFor();
        await form.getByRole('textbox', { name: 'Ad soyad' }).fill('Ayşe Yılmaz');
        await form.getByRole('textbox', { name: 'E-posta', exact: true }).fill(account.email);
        await form.getByLabel('Parola', { exact: true }).fill(account.password);
        await form.getByRole('checkbox', { name: /KVKK/ }).click();
        await shot('kayit');
        await form.getByRole('button', { name: 'Hesap oluştur' }).click();
      } else {
        await page.goto(`${WEB}/hesap/giris`);
        await byId('giris').waitFor();
        await byId('giris-eposta').fill(account.email);
        await byId('giris-parola').fill(account.password);
        await shot('giris');
        await byId('giris-gonder').click();
      }
      await page.waitForFunction(() => /^\/hesap\/?$/.test(location.pathname), null, {
        timeout: 15000,
      });
    }

    // 1) Arama
    await page.goto(`${WEB}/`);
    await byId('sohbet').waitFor();
    await shot('arama');
    const write = async (text) => {
      await byId('sohbet-girdi').fill(text);
      await byId('sohbet-gonder').click();
    };
    await write('İstanbul’dan Antalya’ya uçuş');
    await byId('takvim-ac').click();
    for (let i = 0; i < 12 && !(await byId(`gun-${date}`).isVisible()); i++) {
      await page.getByRole('button', { name: 'Sonraki ay' }).click();
    }
    await byId(`gun-${date}`).click();
    // Sesle yanıt: onaydan önce mikrofon açılmaz, onaydan sonra söylenen gönderilir
    await byId('sohbet-mikrofon').click();
    await byId('ses-onayi').waitFor();
    await shot('ses-onayi');
    if (await page.evaluate(() => window.fmSpeechStarts)) fail('onaydan önce mikrofon açıldı');
    // Ret düğmesi de görünür alana gelebilmeli ve sohbeti olduğu yerde bırakmalı
    await byId('ses-reddet').click();
    await byId('sohbet-mikrofon').click();
    await byId('ses-onayla').click();
    await page.getByText('tek yön, tek başıma', { exact: true }).waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'Ekonomi', exact: true }).click();
    await byId('sohbet-ara').waitFor();
    await shot('sohbet-ozeti');
    await byId('sohbet-ara').click();

    // 2) Sonuçlar (gerçek API): önce kaydırmalı kartlar, sonra liste
    await byId('kart').waitFor({ timeout: 20000 });
    await shot('ucus-kartlari');
    const order = () => byId('kart-sirasi').innerText();
    const expectOrder = (n) =>
      page
        .locator('[data-testid="kart-sirasi"]:visible', { hasText: new RegExp(`^${n} /`) })
        .waitFor({ timeout: 5000 });
    const drag = async (dx) => {
      await byId('kart').scrollIntoViewIfNeeded();
      const box = await byId('kart').boundingBox();
      const x = box.x + box.width / 2;
      const y = box.y + 40;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y, { steps: 8 });
      await page.mouse.up();
    };
    if (!(await order()).startsWith('1 /')) fail('kart destesi ilk karttan başlamadı');
    await drag(30); // eşik altı: kart yerinde kalır, ayrıntı da açılmaz
    await page.waitForTimeout(500);
    if (!(await order()).startsWith('1 /')) fail('kısa sürükleme kartı geçirdi');
    await drag(140);
    await expectOrder(2);
    await drag(-140);
    await expectOrder(3);
    if (!page.url().includes('/ucus/sonuclar')) fail('kaydırma ayrıntıyı açtı');
    const likes = await page.evaluate(
      () => JSON.parse(localStorage.getItem('fm.favorites.v1') ?? '[]').length,
    );
    if (likes !== 1) fail(`sağa kaydırma 1 favori eklemeliydi, ${likes} var`);
    await byId('kart-geri-al').click();
    await expectOrder(2);
    await byId('segment-list').click();
    await page.locator('[data-testid^="ucus-fo_"]:visible').first().waitFor();
    await shot('ucus-sonuclari');
    if (width >= 600) {
      if (!(await byId('ucus-filtreleri').isVisible())) await byId('filtre-ac').click();
      await byId('ucus-filtreleri').waitFor();
      await byId('filtre-aktarmasiz').click();
      await shot('ucus-filtreler');
      await byId('filtre-temizle').click();
    }
    const verified = page.locator('[data-testid^="ucus-fo_"]', { hasText: 'Doğrulanmış fırsat' });
    const card = (await verified.count())
      ? verified.first()
      : page.locator('[data-testid^="ucus-fo_"]').first();
    await card.click();

    // 3) Teklif detayı: toplam + kırılım + sağlayıcı + iade koşulu
    await byId('teklif-detayi').waitFor();
    await byId('fiyat-karti-toplam').waitFor();
    await byId('iade-kosulu').waitFor();
    for (const el of await page
      .locator('[data-testid$="dogrulanmis"], [data-testid$="guncel"]')
      .all()) {
      if ((await el.innerText()).includes('%')) fail('fırsat alanında yüzde gösterildi');
    }
    await shot('teklif-detayi');
    await byId('devam-et').click();

    // 4) Yolcu bilgileri
    await byId('rezervasyon-formu').waitFor();
    await byId('rezervasyon-olustur').click();
    await byId('form-hata-ozeti').waitFor();
    await shot('yolcu-formu-hatalar');
    await byId('yolcu-0-ad').fill('Ayşe');
    await byId('yolcu-0-soyad').fill('Yılmaz');
    await byId('yolcu-0-dogum').fill('01.02.1990');
    await byId('iletisim-eposta').fill('ayse@example.com');
    await byId('iletisim-telefon').fill('0555 123 45 67');
    await noCardFields();
    await byId('rezervasyon-olustur').click();

    if (LIVE) {
      // 5L) Fiyat değiştiyse (olasılıksal) yeni tutarı açıkça onayla; tekrar değişirse tekrar.
      await page
        .locator('[data-testid="fiyat-degisti"]:visible, [data-testid="odeme"]:visible')
        .first()
        .waitFor({ timeout: 20000 });
      let confirmedTotal = null;
      for (let i = 0; i < 3 && (await byId('fiyat-degisti').isVisible()); i++) {
        priceChanges += 1;
        confirmedTotal = await byId('yeni-toplam').innerText();
        await shot(i === 0 ? 'fiyat-degisti' : 'fiyat-yeniden-degisti');
        await byId('fiyati-onayla').click();
        await page
          .locator('[data-testid="fiyat-yeniden-degisti"]:visible, [data-testid="odeme"]:visible')
          .first()
          .waitFor({ timeout: 20000 });
      }
      // 6L) Ödeme özeti → API'nin gerçek sandbox checkout sayfası (uygulama dışı) → 303 ile dönüş
      await byId('odeme').waitFor();
      const payTotal = await byId('odenecek-tutar').innerText();
      if (confirmedTotal && payTotal !== confirmedTotal)
        fail(`ödeme tutarı (${payTotal}) onaylanan tutardan (${confirmedTotal}) farklı`);
      await noCardFields();
      await shot('odeme');
      await byId('odeme-sayfasina-git').click();
      await page.waitForURL((u) => u.href.startsWith(`${API}/sandbox/checkout/`), {
        timeout: 20000,
      });
      await noCardFields();
      await shot('sandbox-odeme-api');
      await page.getByRole('link', { name: 'Onaylanan kart' }).click();
      await noCardFields();
      await page.getByRole('button', { name: 'Doğrulamayı onayla' }).click();
      await page.waitForURL(
        (u) =>
          u.href.startsWith(`${WEB}/rezervasyon/`) && u.searchParams.get('result') === 'success',
        {
          timeout: 20000,
        },
      );

      // 7L) Durum: üye oturumu yenilenir, isConfirmed gelince "kesinleşti"
      await byId('rezervasyon-durumu').waitFor({ timeout: 20000 });
      await page
        .locator('[data-testid="kesin-rezervasyon"]:visible')
        .first()
        .waitFor({ timeout: 30000 });
      await page.waitForFunction(
        () => document.body.innerText.includes('Bilet/voucher düzenlendi'),
        null,
        {
          timeout: 20000,
        },
      );
      await shot('rezervasyon-kesin');

      // 8L) İptal talebi (kesinleşmiş + tahsil edilmiş rezervasyon)
      await byId('iptal-talebi').click();
      await byId('iptal-formu').waitFor();
      await byId('iptal-neden-PLAN_CHANGED').click();
      await shot('iptal-formu');
      await byId('iptal-gonder').click();
      await byId('iptal-talebi-alindi').waitFor({ timeout: 15000 });
      await shot('iptal-talebi-alindi');
      await page.getByRole('button', { name: 'Rezervasyon durumuna dön' }).click();
      await byId('rezervasyon-durumu').waitFor();
      // Sonuç: iade/iptal; ya da sağlayıcı iptali başarısızsa (realistic profilde ~%2) manuel inceleme.
      // Üçü de sözleşmede geçerli son durumlardır; hiçbirinde "kesinleşti" gösterilmemeli.
      await page.waitForFunction(
        () => /İade edildi|İptal edildi|Ekibimiz inceliyor/.test(document.body.innerText),
        null,
        { timeout: 30000 },
      );
      if (await page.locator('[data-testid="kesin-rezervasyon"]:visible').count())
        fail('iptal sonrası hâlâ "kesinleşti" gösteriliyor');
      await shot('rezervasyon-iptal-iade');

      // 9L) Bildirimler (gerçek API, e-postalar mock olarak kaydedilir)
      await page.goto(`${WEB}/hesap/bildirimler`);
      await byId('bildirimler').waitFor({ timeout: 15000 });
      await page.waitForFunction(() => /kesinleşti/i.test(document.body.innerText), null, {
        timeout: 20000,
      });
      await shot('bildirimler');
    } else {
      // 5) Fiyat değişti → onay → bir kez daha değişti → yeni tutarla tekrar onay
      await byId('fiyat-degisti').waitFor({ timeout: 15000 });
      await shot('fiyat-degisti');
      // FG-13: "Şimdi onaylama" → durumda iki eylem (incele / başka teklif) ve onay için son an.
      await byId('vazgec').click();
      await byId('rezervasyon-durumu').waitFor();
      await byId('baska-teklif-sec').waitFor();
      await byId('fiyat-onay-son-an').waitFor();
      await shot('fiyat-onay-bekliyor');
      await byId('fiyati-incele').click();
      await byId('fiyat-degisti').waitFor();
      const firstNew = await byId('yeni-toplam').innerText();
      await byId('fiyati-onayla').click();
      await byId('fiyat-yeniden-degisti').waitFor();
      const secondNew = await byId('yeni-toplam').innerText();
      if (firstNew === secondNew) fail('PRICE_CHANGED_AGAIN sonrası yeni tutar gösterilmedi');
      await shot('fiyat-yeniden-degisti');
      await byId('fiyati-onayla').click();

      // 6) Ödeme özeti → sandbox (hosted) ödeme sayfası; uygulamada kart alanı yok
      await byId('odeme').waitFor();
      const payTotal = await byId('odenecek-tutar').innerText();
      if (payTotal !== secondNew)
        fail(`ödeme tutarı (${payTotal}) onaylanan tutardan (${secondNew}) farklı`);
      await noCardFields();
      await shot('odeme');
      await byId('odeme-sayfasina-git').click();
      await byId('sandbox-odeme').waitFor();
      await noCardFields();
      await shot('sandbox-odeme');
      await byId('sandbox-success').click();
      await byId('sandbox-3ds').waitFor();
      await noCardFields();
      await byId('sandbox-onayla').click();

      // 7) Durum: önce "henüz kesin değil", sonra yalnız isConfirmed ile "kesinleşti"
      await byId('rezervasyon-durumu').waitFor();
      if (await page.locator('[data-testid="kesin-rezervasyon"]:visible').count())
        fail('onaydan önce kesin rezervasyon gösterildi');
      await shot('rezervasyon-bekliyor');
      await page
        .locator('[data-testid="kesin-rezervasyon"]:visible')
        .first()
        .waitFor({ timeout: 20000 });
      await page.waitForFunction(
        () => document.body.innerText.includes('Tahsilat tamamlandı'),
        null,
        {
          timeout: 10000,
        },
      );
      await shot('rezervasyon-kesin');
    }

    // 8) Fırsatlar vitrini ve hesap
    await page.goto(`${WEB}/firsatlar`);
    await page.waitForLoadState('networkidle');
    await shot('firsatlar');
    await page.goto(`${WEB}/hesap`);
    await page.waitForLoadState('networkidle');
    await shot('hesap');
    await byId('ses-onayi-geri-cek').click();
    await byId('ses-onayi-hesap').waitFor({ state: 'detached' });
    if (await page.evaluate(() => localStorage.getItem('fm.voiceConsent.v1')))
      fail('geri çekilen ses onayı silinmedi');
    if (SERVERLESS) {
      if (await page.locator('[data-testid="personel-girisi-baglanti"]').count())
        fail('sunucusuz sürümde personel girişi görünüyor');
      await page.goto(`${WEB}/firsatlar`);
      await page.locator('[data-testid^="firsat-deal_"]:visible').first().click();
      await byId('teklif-detayi').waitFor();
      await page.goto(`${WEB}/favoriler`);
      await page.waitForTimeout(1000);
      await shot('favoriler');
      await page.goto(`${WEB}/hesap`);
      if (outside.length) fail(`dışarıya istek yapıldı: ${outside[0]}`);
    }
    await byId('lisanslar-baglanti').click();
    await byId('lisanslar').waitFor();
    await shot('lisanslar');
  } catch (err) {
    // Hata anının görüntüsü ve sayfa metni (git dışı: e2e/sonuclar/)
    const dir = path.resolve(here, 'sonuclar');
    await mkdir(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, `hata-${MODE}-${label}.png`) }).catch(() => {});
    console.error(
      `--- ${MODE} ${label} hata anı: ${page.url()}\n${(await page.innerText('body').catch(() => '')).slice(0, 1500)}`,
    );
    throw err;
  }

  if (errors.length) fail(`sayfa hataları: ${errors.join(' | ')}`);
  await browser.close();
  return { shots: n, priceChanges };
}

await mkdir(OUT, { recursive: true });
const date = await pickDate();
console.log(`E2E (${MODE}): IST→AYT ${date}`);
const runs = [
  [320, '320', 'light'],
  [1280, 'masaustu', 'light'],
];
// Koyu tema (FG-09): mock kipte 320 px'de aynı akış bir kez daha.
if (!LIVE && process.env.E2E_DARK !== '0') runs.push([320, 'koyu-320', 'dark']);
for (const [w, label, scheme] of runs) {
  const { shots, priceChanges } = await run(w, label, date, scheme);
  console.log(
    `✓ ${MODE} ${label} (${w}px): akış tamam, ${shots} ekran görüntüsü` +
      (LIVE ? `, fiyat değişimi onayı: ${priceChanges}` : ''),
  );
}
