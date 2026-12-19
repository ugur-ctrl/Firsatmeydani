// Uçtan uca akış (Playwright, Expo web dışa aktarımı üzerinde).
// Arama/teklif verisi GERÇEK API'den (mock sağlayıcılar); rezervasyon/ödeme cihaz içi mock katmandan
// (EXPO_PUBLIC_BOOKING_API=mock). Kart alanı yoktur; ödeme sandbox sayfasında sonuç seçilerek tamamlanır.
//
// Ön koşul: API çalışıyor (E2E_API_URL, varsayılan http://localhost:3100/v1) ve web paketi
// `EXPO_PUBLIC_API_URL=<aynı adres> pnpm build` ile üretilip `pnpm serve:web` ile sunuluyor
// (E2E_WEB_URL, varsayılan http://localhost:8091).
//
// Çıktı: docs/ekran-goruntuleri/{320,masaustu}-NN-*.png (deviceScaleFactor 2)
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../../docs/ekran-goruntuleri');
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:8091';
const API = process.env.E2E_API_URL ?? 'http://localhost:3100/v1';
const SHOTS = process.env.E2E_SHOTS !== '0';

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

async function run(width, label, date) {
  const browser = await chromium.launch({
    executablePath: process.env.E2E_CHROMIUM || undefined,
  });
  const context = await browser.newContext({
    viewport: { width, height: width < 600 ? 780 : 900 },
    deviceScaleFactor: 2,
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
  });
  // Mock senaryo: fiyat iki kez değişir (PRICE_CHANGED + PRICE_CHANGED_AGAIN), durum adımları hızlı.
  await context.addInitScript(() => {
    localStorage.setItem(
      'fm.mock.settings.v1',
      JSON.stringify({ priceChange: 'force_twice', stepMs: 700, lateConfirmMs: 4000 }),
    );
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
      const file = path.join(OUT, `${label}-${String(n).padStart(2, '0')}-${name}.png`);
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

  // 1) Arama
  await page.goto(`${WEB}/`);
  await byId('ucus-arama-formu').waitFor();
  await shot('arama');
  await byId('tarih-sec').click();
  for (let i = 0; i < 12 && !(await byId(`gun-${date}`).isVisible()); i++) {
    await page.getByRole('button', { name: 'Sonraki ay' }).click();
  }
  await byId(`gun-${date}`).click();
  await byId('ucus-ara').click();

  // 2) Sonuçlar (gerçek API)
  await page.locator('[data-testid^="ucus-fo_"]').first().waitFor({ timeout: 20000 });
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

  // 5) Fiyat değişti → onay → bir kez daha değişti → yeni tutarla tekrar onay
  await byId('fiyat-degisti').waitFor({ timeout: 15000 });
  const firstNew = await byId('yeni-toplam').innerText();
  await shot('fiyat-degisti');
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

  // 7) Durum: önce "henüz kesin değil", sonra yalnız isConfirmed ile "kesinleşti"
  await byId('rezervasyon-durumu').waitFor();
  if (await page.locator('[data-testid="kesin-rezervasyon"]:visible').count())
    fail('onaydan önce kesin rezervasyon gösterildi');
  await shot('rezervasyon-bekliyor');
  await page
    .locator('[data-testid="kesin-rezervasyon"]:visible')
    .first()
    .waitFor({ timeout: 20000 });
  await page.waitForFunction(() => document.body.innerText.includes('Tahsilat tamamlandı'), null, {
    timeout: 10000,
  });
  await shot('rezervasyon-kesin');

  // 8) Fırsatlar vitrini ve hesap
  await page.goto(`${WEB}/firsatlar`);
  await page.waitForLoadState('networkidle');
  await shot('firsatlar');
  await page.goto(`${WEB}/hesap`);
  await page.waitForLoadState('networkidle');
  await shot('hesap');

  if (errors.length) fail(`sayfa hataları: ${errors.join(' | ')}`);
  await browser.close();
  return n;
}

await mkdir(OUT, { recursive: true });
const date = await pickDate();
console.log(`E2E: IST→AYT ${date}`);
for (const [w, label] of [
  [320, '320'],
  [1280, 'masaustu'],
]) {
  const shots = await run(w, label, date);
  console.log(`✓ ${label} (${w}px): akış tamam, ${shots} ekran görüntüsü`);
}
