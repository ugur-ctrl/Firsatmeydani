# frontend-mobil için tasarım/UX görevleri

Kaynak: `UX_ERISILEBILIRLIK_INCELEMESI.md` (UX-xx), `GORSEL_DIL.md`, `METIN_REHBERI.md`.

Öncelikler:

- **P1:** Kullanılabilirlik testinden ve AA iddiasından önce kapanmalı.
- **P2:** Bu aşama içinde.
- **P3:** Fırsat buldukça.

Genel kurallar: Yeni metin gerekiyorsa anahtar önce `tr.ts`'e eklenir (içerik sahibi tasarim-ux; anahtarı frontend
ekleyebilir, değeri rehbere uymalı). Renk ve ölçü yalnız `tokens.ts`'ten alınır. Şema değişikliği gerekiyorsa istek
orkestratöre gider.

| #     | Öncelik | Konu                                                                    | Bulgu  | Şema?    |
| ----- | ------- | ----------------------------------------------------------------------- | ------ | -------- |
| FG-01 | P1      | Durum mesajını canlı bölge yap — tamamlandı (5b)                        | UX-01  | Hayır    |
| FG-02 | P1      | Form hata özeti: üstte, duyurulan, odaklı — tamamlandı (6b)             | UX-02  | Hayır    |
| FG-03 | P1      | Web `<html lang="tr">` — tamamlandı (5b)                                | UX-03  | Hayır    |
| FG-04 | P1      | Fırsat kartında sağlayıcı adı ve mock bayrağı                           | UX-04  | **Evet** |
| FG-05 | P2      | Para biçimi "1.234.567,00 TL" — tamamlandı                              | UX-09  | Hayır    |
| FG-06 | P2      | Sekme ikonlarını tek ikon setine geçir — tamamlandı (6b)                | UX-07  | Hayır    |
| FG-07 | P2      | 320 px arama ekranını sıkılaştır — tamamlandı (6b)                      | UX-08  | Hayır    |
| FG-08 | P2      | Web klavye odak göstergesi — tamamlandı (6b)                            | UX-12  | Hayır    |
| FG-10 | P2      | Tarih biçimi (gün adı başta / aralıkta yok) — tamamlandı (6b)           | UX-10  | Hayır    |
| FG-11 | P2      | Hareket azaltma — tamamlandı (6b)                                       | UX-11  | Hayır    |
| FG-13 | P2      | Fiyat onayı reddi ve teyit süresi dolması sonrası yol — tamamlandı (6b) | UX-05  | Belki    |
| FG-14 | P2      | Doğum tarihi alanı — tamamlandı (6b)                                    | UX-13  | Hayır    |
| FG-09 | P3      | Koyu tema — tamamlandı (6b)                                             | —      | Hayır    |
| FG-12 | P3      | Tutarlarda sabit genişlikli rakam — tamamlandı (5b)                     | —      | Hayır    |
| FG-15 | P3      | Durum ekranı bildirimlerini birleştir — tamamlandı (6b)                 | UX-14  | Hayır    |
| FG-16 | P3      | Fırsat kartı sadeleştirme — tamamlandı (6b)                             | UX-15  | Hayır    |
| FG-17 | P3      | "Aktarmasız" sayaç doğrulaması — tamamlandı (6b)                        | UX-16  | Hayır    |
| FG-18 | P3      | Sandbox sonuç açıklamalarını düğmeye bağla — tamamlandı (5b)            | UX-17  | Hayır    |
| FG-19 | P3      | Katalog dışı/testle kilitli metinleri rehbere uydur — tamamlandı (5b)   | UX-21  | Hayır    |
| FG-20 | P3      | İptal talebinde tahmini iadeyi önceden göster — tamamlandı (5b)         | Akış B | **Evet** |

---

## P1

### FG-01 — Rezervasyon durum mesajı canlı bölge olmalı

- **Dosya:** `src/components/booking.tsx` (`BookingHeadline`), gerekirse `src/components/ui.tsx` (`Notice`'e
  `live?: 'polite' | 'assertive'` özelliği).
- **Yapılacak:** Durum mesajının kapsayıcısına `accessibilityLiveRegion="polite"` (Android) ve web'de
  `role="status"` / `aria-live="polite"` ekle. `isConfirmed` true'ya döndüğünde iOS'ta
  `AccessibilityInfo.announceForAccessibility(tr.bookingStatus.confirmedTitle + kod)` çağır. Başarısızlık
  durumlarında (`PAYMENT_FAILED`, `BOOKING_FAILED`) `assertive` kullan.
- **Kabul:** (1) Bileşen testi: `rezervasyon-durum-mesaji` ve `kesin-rezervasyon` öğelerinde live region özelliği
  var. (2) VoiceOver/TalkBack'te durum değişimi başka bir dokunma gerekmeden okunuyor. (3) Aynı mesaj yoklamada
  tekrar tekrar okunmuyor (metin değişmedikçe yeniden çizim duyurulmuyor).

### FG-02 — Yolcu formu hata özeti

- **Dosya:** `src/features/booking/BookingForm.tsx`, `app/rezervasyon/bilgiler/[offerId].tsx`.
- **Yapılacak:** Gönderimde hata varsa özeti formun **üstünde** göster ve `ScrollView`'u başa kaydır. Özete
  `role="alert"` ver ve odağı özete taşı (web: `focus()`, native: `AccessibilityInfo.setAccessibilityFocus`). Özetteki
  her bölüm adı ilgili karta götüren bir bağlantı olsun ("1. yolcu · Yetişkin", "İletişim bilgileri"). Alan
  hatalarındaki `role="alert"` ilk gönderimde toplu okunmasın: alan hataları `polite` kalsın, `alert` yalnız özette
  olsun. Alt kısımdaki özet kalabilir (düğmenin yanında hatırlatma), ama duyurulmamalı.
- **Kabul:** (1) Hatalı gönderimde ekran başa kayıyor ve özet görünüyor. (2) Ekran okuyucu tek bir duyuru yapıyor
  (özet). (3) Özetteki bağlantı ilgili bölüme kaydırıyor ve ilk hatalı alana odaklanıyor. (4) Mevcut
  `BookingForm.test.tsx` geçiyor. Yeni test: özetin `role` değeri `alert`.

### FG-03 — Web sayfa dili

- **Dosya:** yeni `apps/mobile/app/+html.tsx` (Expo Router kök HTML).
- **Yapılacak:** `<html lang="tr">`, `<meta name="viewport" content="width=device-width, initial-scale=1">`. Kullanıcı
  yakınlaştırmasını kapatma (`user-scalable=no` / `maximum-scale=1` **kullanma**, WCAG 1.4.4). `<title>` ekranla
  güncellensin (Expo Router `title` → `document.title`, 2.4.2).
- **Kabul:** `expo export --platform web` çıktısındaki `index.html` `lang="tr"` içeriyor. E2E'ye bir denetim:
  `document.documentElement.lang === 'tr'`.

### FG-04 — Fırsat kartında sağlayıcı adı ve test rozeti

- **Dosya:** `app/(sekmeler)/firsatlar.tsx`. **Şema:** `packages/contracts/openapi.yaml` `DealSummary`.
- **Orkestratöre şema isteği:** `DealSummary`'ye `provider: ProviderRef` (id, name, mock) ekle. Ek alan, geriye
  uyumlu (minor). Alternatif: `providerName` + `providerMock`.
- **Şema gelene kadar:** Ham `providerId` gösterme. Kart "Sağlayıcı bilgisi teklif detayında" desin (yeni anahtar
  gerekir: `deal.providerInDetail`). Test rozeti yalnız mock olduğu biliniyorsa gösterilsin; şu an tüm ortam mock
  olduğu için `ModeNotice` yeterli.
- **Kabul:** Fırsat kartında `mock-` ile başlayan bir dizge görünmüyor (bileşen testi). Şema gelince kart
  `ProviderLine` bileşenini kullanıyor (teklif kartıyla aynı görünüm).

## P2

### FG-05 — Para biçimi "1.234,56 TL"

**Durum: tamamlandı** (orkestratör, 21.12.2026). Uğur kararı: her tutar "1.234.567,00 TL", yuvarlak eşiklerde de iki
ondalık, "₺" yok.

- **Dosya:** `src/lib/format.ts` (`formatMoney`, `formatMoneyWhole`), testler: `format.test.ts`, `offer.test.tsx`,
  `booking.test.tsx` ve E2E.
- **Yapılacak:** `Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })` + `' TL'`.
  Arada bölünmez boşluk (U+00A0) olsun, satır sonunda "TL" tek başına kalmasın. TRY dışı para birimi gelirse ISO kodu
  sonda kalsın ("12,50 EUR").
- **Kabul:** "2.096,00 TL", "2.400 TL altı". Testlerdeki `₺` beklentileri güncellendi. Tutar katalogda hiçbir yerde
  sabit yazılmıyor. Bu görev frontend testlerini değiştirdiği için frontend-mobil'e ait.

### FG-06 — Sekme ikonları

- **Dosya:** `app/(sekmeler)/_layout.tsx`, `package.json` (ikon paketi).
- **Yapılacak:** Unicode glifleri kaldır. Tek bir açık lisanslı çizgi ikon setinden (MIT/ISC; ör.
  `@expo/vector-icons` içindeki Feather/Ionicons outline) arama (büyüteç), fırsat (etiket veya onay rozeti; alev/saat
  **değil**), favori (kalp), hesap (kişi) kullan. 24 pt, seçili `primary`, seçili değil `inkMuted`. İkonlar
  `accessibilityElementsHidden` olsun; etiket metni zaten var.
- **Kabul:** Dört ikon görsel olarak aynı boyut ve kalınlıkta (320 px ekran görüntüsü). Lisans dosyası/notu eklendi.
  Rakip uygulamalardan ikon alınmadı.

### FG-07 — 320 px arama ekranı

- **Dosya:** `app/(sekmeler)/index.tsx`, `src/components/brand.tsx`.
- **Yapılacak:** Üst çubuk zaten "Fırsatmeydanı" diyor; ekran içindeki büyük marka bloğunu 320–414 px'de kaldır ya da
  tek satıra indir (slogan masaüstünde kalabilir). Test bandını tek satıra indir: "Test sürümü: gerçek satış ve ödeme
  yok." + "Ayrıntı" bağlantısı (tam metin `tr.mode.notice`). Band kapatılamaz olmalı ama kısa olmalı. Yeni anahtar:
  `mode.noticeShort` (değeri tasarim-ux önerisi: "Test sürümü: gerçek satış ve ödeme yok.").
- **Kabul:** 320×640 görünümde "Nereden" ve "Nereye" alanları ilk ekranda görünüyor. Mock uyarısı hâlâ her ekran
  yüklemesinde görünür (kural gereği).

### FG-08 — Web klavye odak göstergesi

- **Dosya:** `src/components/ui.tsx` (`Button`, `Chip`, `Segmented`, `TextField`, `Stepper`), `cards.tsx`
  (favori düğmesi, kart Pressable), `pickers.tsx`.
- **Yapılacak:** Web'de `:focus-visible` karşılığı: Pressable `style={({ focused }) => …}` ile 2 px `colors.focus`
  çerçeve ve 2 px boşluk (`outlineOffset`). `overflow: 'hidden'` çerçeveyi kesmemeli.
- **Kabul:** Playwright ile Tab gezinmesinde her etkileşimli öğenin ekran görüntüsünde görünür odak var. Odak sırası
  görsel sırayla aynı (arama formu → filtre → kartlar).

### FG-10 — Tarih biçimi

- **Dosya:** `src/lib/format.ts` (`formatDay`), `src/components/offer.tsx` (`DealBadge` referans aralığı).
- **Yapılacak:** Gün adı başa: "Cmt, 26 Ara 2026". Referans aralığı ve zaman damgalarında gün adı olmasın
  (`formatDay(x, { weekday: false })`). Aynı yıl içindeki aralık "19 Kas – 19 Ara 2026".
- **Kabul:** `format.test.ts` yeni biçimi doğruluyor. Fırsat kartındaki referans satırı 320 px'de en az bir satır
  kısalıyor.

### FG-11 — Hareket azaltma

- **Dosya:** `src/components/states.tsx` (iskelet), animasyon içeren diğer bileşenler.
- **Yapılacak:** `AccessibilityInfo.isReduceMotionEnabled()` + `reduceMotionChanged` dinleyicisi (web'de
  `matchMedia('(prefers-reduced-motion: reduce)')`). Açıksa nabız animasyonu durur, iskelet sabit `surfaceAlt`
  olur. Küçük bir `useReducedMotion()` kancası yaz.
- **Kabul:** Bileşen testi: kanca `true` döndüğünde `Animated.loop` başlatılmıyor.

### FG-13 — Fiyat onayı reddi ve teyit süresinin dolması

- **Dosya:** `app/rezervasyon/[bookingId]/index.tsx`, `app/rezervasyon/[bookingId]/fiyat-onayi.tsx`,
  `src/lib/errors.ts`.
- **Yapılacak:** (1) "Şimdi onaylama" sonrası durum ekranında `PRICE_CHANGED` için iki eylem göster: "Yeni fiyatı
  incele ve onayla" (var) ve "Başka bir teklif seç" (aramaya dön, mevcut `tr.common.backToSearch`). (2)
  `PRICE_REVALIDATION_REQUIRED` hatasında "Teklifi yeniden aç" eylemi teklif detayına götürsün (orada fiyat yeniden
  doğrulanıyor). (3) Rezervasyonun onay için bekleme süresi API'de varsa (`expiresAt` benzeri) göster: "Bu
  rezervasyon {saat}'e kadar onayınızı bekler." Yoksa orkestratöre alan önerisi.
- **Kabul:** Mock "Fiyat değişir" senaryosunda "Şimdi onaylama" → durum ekranında iki eylem görünüyor. Teyit
  süresinin dolması senaryosunda kullanıcı tek dokunuşla teklif detayına dönebiliyor.

### FG-14 — Doğum tarihi alanı

- **Dosya:** `src/features/booking/BookingForm.tsx` (`DateField`).
- **Yapılacak:** Yer tutucuyu kaldır ya da örnek değer yap ("ör. 05.03.1990"); ipucu etiket altında kalsın.
  Doğum tarihine `autoComplete="birthdate-full"` (Android) ve web'de `autoComplete="bday"` ekle. Yazarken noktaları
  otomatik ekleyen basit bir maske ekle (05031990 → 05.03.1990). Pasaport geçerlilik tarihine `autoComplete` verme.
- **Kabul:** 320-04 eşdeğeri ekran görüntüsünde "GG.AA.YYYY" bir kez görünüyor. Maske testi var.

## P3

### FG-09 — Koyu tema

- **Dosya:** `src/theme/tokens.ts`, tema bağlamı, tüm `colors.*` kullanımları.
- **Yapılacak:** `GORSEL_DIL.md` §2'deki koyu paleti `colorsDark` olarak ekle. `useColorScheme()` ile seçen bir
  `useColors()` kancası yaz ve bileşenleri ona geçir. `tokens.test.ts`'e koyu tema için aynı kontrast listesini ekle.
  Dolu düğme metni koyu temada `inkInverse = #0F141A`.
- **Kabul:** Koyu temada 320 px ekran görüntüleri (arama, sonuç, fiyat değişti, durum). Kontrast testi iki tema için
  yeşil.

### FG-12 — Sabit genişlikli rakam

`typography.price` ve kırılım satırlarında `fontVariant: ['tabular-nums']`. Kabul: fiyat değişti kartlarında
rakamlar hizalı.

### FG-15 — Durum ekranı sadeleştirme

`app/rezervasyon/[bookingId]/index.tsx`: "Ödeme sayfasından döndünüz" notu ile durum mesajını tek kutuda birleştir
(dönüş notu, durum ilk kez değişince kaybolsun). "İşlem no" satırını kartın altına, küçük ve seçilebilir
(`selectable`) metin olarak taşı. Rezervasyon kodu (PNR/voucher) kopyalanabilir olsun. Kabul: 320-09 eşdeğerinde
durum mesajı ilk ekranda tek kutu.

### FG-16 — Fırsat kartı sadeleştirme

`app/(sekmeler)/firsatlar.tsx`: alt satırda güzergâhı tekrarlama (yalnız tarih, saat, havayolu, tarife). Uzun
referans açıklamasını "Referans nasıl hesaplandı?" açılır bölümüne al. Kısa satır (`deal.referenceShort`) her zaman
görünür kalsın. Açılır bölüm `accessibilityState.expanded` taşısın. Kabul: 320 px'de fırsat kartı en az %30 kısalıyor.
Kaynak ve gözlem sayısı açmadan görünüyor.

### FG-17 — "Aktarmasız" sayacı

masaustu-03'te "Aktarmasız" seçiliyken 17/17. Mock veride aktarmalı uçuş olan bir güzergâhla elle doğrula. Hata
varsa `src/features/filters/filters.ts`. Kabul: aktarmalı uçuş içeren aramada sayı azalıyor.

**Sonuç (6b):** Filtre doğru. IST→AYT mock verisinde yalnız aktarmasız uçuş var (17/17 bu yüzden). ADB→TZX
(6 sonucun 6'sı aktarmalı) aramasında "Aktarmasız" seçilince sayı 0/6 oluyor; birim testi `filters.test.ts` karışık listeyi
doğruluyor.

### FG-18 — Sandbox sonuç açıklamaları

`app/odeme/sandbox/[sessionId].tsx`: açıklamayı düğmenin `accessibilityHint`'i yap (görünür metin kalsın). Kabul:
düğmenin erişilebilir açıklaması `hint` metnini içeriyor.

### FG-19 — Testle kilitli ve katalog dışı metinler

- `price.fx`: "MOCK kur tablosu" → "test kur tablosu". `offer.test.tsx`'teki `/MOCK kur/` beklentisi birlikte
  güncellenmeli (tasarim-ux testi değiştirmedi).
- `src/api/mock/*` problem ve zaman çizelgesi metinleri (ör. "Sağlayıcıya iletildi", "Fiyat ve yer durumu
  sağlayıcıda (mock) yeniden teyit ediliyor"): "teyit" → "doğrula", "(mock)" → "(test)". Canlı modda bu metinler
  sunucudan geliyor; aynı düzeltme için backend'e not (orkestratör).
- Kabul: kullanıcıya görünen metinde "teyit" ve "mock" geçmiyor (geliştirici ekranı hariç). Basit bir
  tarama testi eklenebilir.

### FG-20 — İptal talebinde tahmini iade (şema)

İptal formunda tahmini iade tutarı talep **öncesi** gösterilsin. Bunun için `GET /bookings/{id}` yanıtında ya da ayrı
bir uçta tahmini iade bilgisi gerekiyor. Orkestratöre şema önerisi. Metin hukukla netleşecek ("tahmini, kesin tutar
inceleme sonrası").

## Marka: Meydan + Bilet sonrası (21.12.2026)

Renk değerleri `tokens.ts`'e işlendi. Bileşenlerde tek değişiklik: marka işareti `colors.primary` yerine
`colors.brand` kullanıyor (`src/components/brand.tsx`). Ayrıntı: `GORSEL_DIL.md` §8.

### FG-21 — Marka yazı tipleri (P2) — tamamlandı (6b)

- **Dosya:** `apps/mobile/package.json`, `app/_layout.tsx`, `src/theme/tokens.ts` (`typography` → `fontFamily`),
  uygulama içi "Lisanslar" sayfası.
- **Yapılacak:** `expo-font` ile `@expo-google-fonts/outfit` (600, 700) ve `@expo-google-fonts/inter` (400, 600, 700) yükle. `display`/`title` → Outfit, diğerleri → Inter. `price` ve kırılım satırlarına `fontVariant:
['tabular-nums']` (FG-12 ile birleşir). Yüklenene kadar açılış ekranı (`SplashScreen.preventAutoHideAsync`). OFL
  1.1 metinlerini lisans sayfasına ekle. Tasarımcı son kararı vermeden önce yapılırsa yazı tipi kolayca
  değiştirilebilir kalsın (aile adı tek yerde).
- **Kabul:** iOS, Android ve web'de başlıklar Outfit, gövde Inter. Türkçe karakterler (İ ı ğ ş ç ö ü) doğru çiziliyor
  (ekran görüntüsü). `allowFontScaling` ve `MAX_FONT_SCALE` korunuyor. Web ilk yükleme boyutu artışı not edildi.

### FG-22 — Mandalina vurgu ve bilet koçanı motifi (P3, tasarımcı sonrası) — tamamlandı (6b)

- **Yapılacak:** Tasarımcı çizimi geldiğinde `accent: '#FF8A3D'` token'ını ekle. Teklif kartında yolculuk ile toplam
  fiyat arasına delikli ayırıcı ekle (dekoratif, `accessibilityElementsHidden`). Mandalina metin rengi olarak
  kullanılmaz; dolgu üstünde metin `#1F2430`.
- **Kabul:** Mandalina yalnız dekor ve dolgu olarak kullanılıyor. Kart 320 px'de uzamıyor. Kontrast testi geçiyor.

### FG-23 — Logo SVG'si (P3, tasarımcı sonrası) — çalışma logosu işlendi (Kesişim, 21.12.2026); tasarımcı çizimi bekliyor

`src/components/brand.tsx` içindeki "F" yer tutucusunu tasarımcının SVG amblemi ve kelime markasıyla değiştir
(`react-native-svg`). Uygulama simgesi ve favicon (`app.json`) güncellenir. Kabul: 16, 32, 180 ve 1024 px boyutlarında
simge okunaklı.
