# Ekran akışı — mobil ve web uygulaması (Aşama 3)

Uygulama: `apps/mobile` (Expo SDK 58, Expo Router, react-native-web). iOS, Android ve web aynı koddan çalışır.
Arayüz Türkçe, para birimi TRY. Bütün sağlayıcılar **mock**, ödeme yalnız **sandbox**. Uygulamada **kart alanı yoktur**.

## Akış

```mermaid
flowchart TD
  subgraph Sekmeler
    ARA["Ara (/)<br/>sohbetle arama: yalnız eksik bilgi sorulur,<br/>özet onayı, son aramalar"]
    FIR["Fırsatlar (/firsatlar)<br/>yalnız verifiedDeal === true"]
    FAV["Favoriler (/favoriler)"]
    HES["Hesap (/hesap)<br/>geçmiş, misafir rezervasyonları"]
  end

  ARA -->|Uçuş ara| US["Uçuş sonuçları (/ucus/sonuclar)<br/>kaydırmalı kartlar veya liste,<br/>filtre: aktarma, bagaj, saat, fiyat"]
  ARA -->|Otel ara| OS["Otel sonuçları (/otel/sonuclar)<br/>kaydırmalı kartlar veya liste,<br/>filtre: fiyat, yıldız, pansiyon, iptal"]
  US --> TD["Teklif detayı (/teklif/:offerId)<br/>toplam + kırılım, sağlayıcı (mock),<br/>x dk önce doğrulandı, iade/iptal koşulu,<br/>Fiyatı şimdi doğrula (reprice)"]
  OS --> TD
  FIR --> TD
  FAV --> TD
  TD -->|devam| YB["Yolcu / konuk bilgileri<br/>(/rezervasyon/bilgiler/:offerId)<br/>ADT/CHD/INF yaş kontrolü,<br/>dış hatta pasaport zorunlu"]
  YB -->|POST /bookings| K{booking.status}
  K -->|PRICE_CHANGED| FO["Fiyat onayı (/rezervasyon/:id/fiyat-onayi)<br/>eski ve yeni toplam yan yana"]
  FO -->|accept-price 409 PRICE_CHANGED_AGAIN| FO
  FO -->|onaylandı| OD
  K -->|AWAITING_PAYMENT| OD["Ödeme özeti (/rezervasyon/:id/odeme)"]
  OD -->|POST payment-session| HC["Barındırılan ödeme sayfası<br/>live: checkoutUrl (WebBrowser / yönlendirme)<br/>mock: /odeme/sandbox/:sessionId"]
  HC -->|dönüş ?odeme=donus| RD["Rezervasyon durumu (/rezervasyon/:id)<br/>GET /bookings/:id her 2 sn,<br/>zaman çizelgesi"]
  RD -->|PAYMENT_FAILED| OD
  RD -->|"isConfirmed + CAPTURED/FULFILLED<br/>veya ödeme öncesi"| IP["İptal / değişiklik talebi<br/>(/rezervasyon/:id/iptal)"]
  HES --> GIR["Giriş / Kayıt (/hesap/giris, /hesap/kayit)"]
  HES --> BIL["Bildirimler (/hesap/bildirimler)"]
  HES --> GEL["Geliştirici: mock senaryoları<br/>(/hesap/gelistirici, yalnız mock)"]
  HES --> RD
```

## Ekranlar

| Ekran                 | Rota                                     | Veri kaynağı                               |
| --------------------- | ---------------------------------------- | ------------------------------------------ |
| Sohbetle arama        | `/`                                      | yerel (son aramalar: AsyncStorage)         |
| Uçuş sonuçları        | `/ucus/sonuclar`                         | **gerçek API** `POST /search/flights`      |
| Otel sonuçları        | `/otel/sonuclar`                         | **gerçek API** `POST /search/hotels`       |
| Teklif detayı         | `/teklif/[offerId]`                      | **gerçek API** `GET /offers/{id}`, reprice |
| Fırsat vitrini        | `/firsatlar`                             | **gerçek API** `GET /deals`                |
| Favoriler             | `/favoriler`                             | yerel (AsyncStorage)                       |
| Yolcu/konuk bilgileri | `/rezervasyon/bilgiler/[offerId]`        | rezervasyon kaynağı (mock/live)            |
| Fiyat onayı           | `/rezervasyon/[bookingId]/fiyat-onayi`   | rezervasyon kaynağı                        |
| Ödeme özeti           | `/rezervasyon/[bookingId]/odeme`         | rezervasyon kaynağı                        |
| Sandbox ödeme (mock)  | `/odeme/sandbox/[sessionId]`             | yalnız mock                                |
| Rezervasyon durumu    | `/rezervasyon/[bookingId]`               | rezervasyon kaynağı (2 sn yoklama)         |
| İptal/değişiklik      | `/rezervasyon/[bookingId]/iptal`         | rezervasyon kaynağı                        |
| Hesap, giriş, kayıt   | `/hesap`, `/hesap/giris`, `/hesap/kayit` | rezervasyon kaynağı (kimlik)               |
| Bildirimler           | `/hesap/bildirimler`                     | rezervasyon kaynağı                        |
| Mock senaryoları      | `/hesap/gelistirici`                     | yalnız mock                                |

Sistem sağlığı (`GET /providers/health`) api-client'ta var; arayüzde gösterilmiyor (Aşama 5 backoffice).

## Sohbetle arama ve kaydırmalı kartlar

Uğur kararı (21.12.2026): klasik arama formu kalktı; arama yazılı soru-cevapla yapılır.

- **Ayrıştırma** `src/features/assistant/parse.ts`: kural tabanlı Türkçe; yapay zekâ modeli ve ağ çağrısı yok, yazılanlar
  saklanmaz. Yer, tarih/aralık, gece, kişi, çocuk yaşı, kabin ve tür (uçuş/otel) tanınır.
- **Akış** `src/features/assistant/dialog.ts`: yan etkisiz durum makinesi. Eksik bilgi sorulur, sözleşme sınırları
  (9 koltuk, 30 gece, 330 gün …) açıklanarak uygulanır, aramadan önce özet onaylatılır.
- **Gidiş-dönüş:** API tek yön arar. Gidiş, dönüş ve otel ayrı aramalardır ve ayrı rezerve edilir; ekranda yazılır.
- **Kartlar** `src/components/SwipeDeck.tsx`, `ResultDeck.tsx`: sağa = favoriye ekle, sola = geç, dokun = ayrıntı, geri al.
  Aynı eylemler düğme olarak da vardır (WCAG 2.5.1). “Liste” görünümü ve filtreler duruyor.
- **Sesle giriş** `speech.ts`, `useVoice.ts`, `VoicePanel.tsx`: ilk kullanımda açık onay istenir (bkz. GUVENLIK.md
  "Sesle arama"). Yerel modül gerektirir: Expo Go'da düğme görünmez, geliştirme derlemesi (dev build) gerekir.

## Mock / live anahtarı

Arama, teklif, reprice, fırsat ve sağlayıcı sağlığı **her zaman** gerçek API'den gelir (`EXPO_PUBLIC_API_URL`).
Kimlik, rezervasyon ve ödeme uçlarının kaynağı tek bir ayarla seçilir:

```bash
EXPO_PUBLIC_BOOKING_API=mock   # varsayılan: cihaz içi, sözleşmeye birebir uyan mock katman
EXPO_PUBLIC_BOOKING_API=live   # aynı uçlar EXPO_PUBLIC_API_URL'deki gerçek API'den
```

Geçiş tek noktadadır: `apps/mobile/src/api/booking.ts` → `bookingApi = mockBookingApi ?? api`. Her iki taraf da
`@firsatmeydani/api-client` içindeki aynı `BookingApi` arayüzünü uygular, ekranlar farkı bilmez. Bilinmeyen değer
uygulamayı açılışta durdurur (`src/config/env.ts`).

Mock katman (`src/api/mock/mockBookingApi.ts`) sözleşmedeki durum makinesini taklit eder ve şu senaryoları üretir:

| Senaryo                         | Nasıl seçilir                                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| PRICE_CHANGED                   | Geliştirici ekranı → "Fiyat değişir" (veya "Gerçek reprice sonucu")                                                                         |
| PRICE_CHANGED_AGAIN (409)       | "Fiyat iki kez değişir": ilk onay 409 döner, yeni tutar tekrar sorulur                                                                      |
| Ödeme başarılı                  | Sandbox sayfası → "Onaylanan kart" → "Doğrulamayı onayla"                                                                                   |
| Geç onay (BOOKING_PENDING uzun) | "Onaylanan kart, sağlayıcı onayı gecikir"                                                                                                   |
| BOOKING_FAILED → iade           | "Onaylanan kart, sağlayıcı rezervasyonu yapamaz" (CAPTURE_THEN_COMPENSATE)                                                                  |
| Ödeme reddi / 3DS başarısız     | "Bakiyesi yetersiz kart" / "Reddedilen kart" / "Doğrulama başarısız olsun" / "Ödemeden vazgeç" → PAYMENT_FAILED (nedeni zaman çizelgesinde) |
| 409 PRICE_REVALIDATION_REQUIRED | Fiyat teyidinden 15 dakika sonra ödeme oturumu açmak                                                                                        |

Live kipte (`EXPO_PUBLIC_BOOKING_API=live`) ödeme düğmesi API'nin `checkoutUrl` adresini açar
(`/v1/sandbox/checkout/{sessionId}`, API'nin kendi sandbox sayfası). Önce deneme kartı, sonra banka doğrulaması adımı gelir; düğme form gönderir, API imzalı
sandbox webhook'unu işler ve `303` ile `returnUrl`'e döner (`?bookingId&sessionId&result` eklenir). Web'de bu tam sayfa
yüklemedir: üye oturumu yenileme jetonuyla geri gelir (durum sorgusu oturum hazır olunca başlar), misafir jetonu
cihazdan okunur. `PAYMENT_RETURN_URL_ALLOWLIST` web kökenini (ör. `http://localhost:8091/`) ve `firsatmeydani://`
şemasını içermelidir. Live'da fiyat değişimi mock sağlayıcının olasılığına bağlıdır (`MOCK_PROVIDER_PROFILE=realistic`
ile reprice'ların yaklaşık %15'i). API'de zorla tetiklemek için bir ortam ayarı yoktur; kesin senaryo için mock kip
kullanılır.

Mock verisi cihazda tutulur (`fm.mock.db.v1`). Parolalar SHA-256 özetiyle saklanır. Kart verisi hiçbir modda toplanmaz.

## Değişmez kurallar ve nerede uygulandıkları

- **Fırsat rozeti** (`src/components/offer.tsx` `DealBadge`): yalnız `deal.verifiedDeal === true` ve referans varken
  "Doğrulanmış fırsat" gösterilir. **Yüzde indirim gösterilmez**, `discountPercent` okunmaz. Bunun yerine
  "Son 30 günün referans fiyatından X TL düşük" yazılır; referansın kaynağı, yöntemi, tarih aralığı ve gözlem sayısı
  da gösterilir. Diğer tekliflerde yalnız "Güncel teklif" yazar; üstü çizili fiyat yoktur.
- **Fiyat şeffaflığı**: her teklif kartı toplamı (vergi ve servis bedeli dahil), kırılımı, sağlayıcıyı (mock işaretiyle),
  "x dk önce doğrulandı" bilgisini ve iade/iptal koşulunu gösterir. Tutarlar `Intl.NumberFormat('tr-TR', {currency:'TRY'})`
  ile biçimlenir. Saatler `*Local` alanlarından okunur.
- **PRICE_CHANGED**: eski ve yeni toplam yan yana gösterilir. Onay düğmesinin etiketi tutarı içerir. 409
  `PRICE_CHANGED_AGAIN` gelirse problem gövdesindeki `currentTotal` hemen gösterilir. Ardından rezervasyon yeniden
  okunur ve yeni tutar tekrar sorulur.
- **PRICE_REVALIDATION_REQUIRED** (ödeme oturumu, fiyat teyidi 15 dk'dan eski): rezervasyon yeniden okunur.
  `AWAITING_PAYMENT` ise yeni Idempotency-Key ile bir kez daha oturum açılır, `PRICE_CHANGED` ise onay ekranına gidilir.
- **İptal**: ödeme öncesinde (`AWAITING_PAYMENT`, `PAYMENT_FAILED`, `PRICE_CHANGED`) yalnız iptal mümkündür ve rezervasyon
  hemen `CANCELLED` olur. Kesinleşmiş ve tahsil edilmiş rezervasyonda (`isConfirmed` + `CAPTURED`/`FULFILLED`) iptal
  (`CANCELLATION_REQUESTED` → iade) veya değişiklik talebi (`IN_REVIEW`) açılır. Kurallar `cancellationMode` içinde
  (`src/lib/terms.ts`). İptal talebinden sonra gelen iade durumlarında üst mesaj "rezervasyon yapılamadı" demez;
  iptal ve tam/kısmi iade ya da manuel inceleme söylenir (`tr.bookingStatus.headlineAfterCancel`).
- **Kesin rezervasyon**: "Rezervasyonunuz kesinleşti" yalnız `booking.isConfirmed === true` iken gösterilir
  (`BookingHeadline`). Diğer tüm durumlarda "henüz kesin değil" mesajı görünür.
- **Ödeme**: barındırılan ödeme sayfası açılır (native: `expo-web-browser` auth session, web: yönlendirme). Dönüşte
  durum ekranı `GET /bookings/{id}` ile yoklanır.
- **Idempotency**: api-client her mutasyon için bir `Idempotency-Key` üretir. Ağ hatası, 429 ve ≥502 sonrası yeniden
  denemede aynı anahtarı kullanır. Kesin bir yanıt gelince anahtar serbest bırakılır.

## Kullanım alışkanlıkları

Son aramalar ve favoriler AsyncStorage'da tutulur. Hızlı tarihler (bugün, yarın, hafta sonu, gelecek hafta) Türkiye
saatine (UTC+3) göre hesaplanır. Yüklenirken iskelet gösterilir; boş durumlar Türkçe açıklama ve eylem içerir. Hatalar
problem+json `title` / `errors[].message` alanlarından Türkçe gösterilir; sunucu başlık göndermezse
`tr.errors` yedekleri kullanılır. Bağlantı yoksa üstte uyarı bandı çıkar.

## Metin kataloğu ve tasarım token'ları

- Tüm arayüz metinleri: `apps/mobile/src/i18n/tr.ts`. Bileşenlerde gömülü Türkçe metin yoktur. İstisnalar: mock
  katmanın sunucuyu taklit eden problem başlıkları ve zaman çizelgesi notları, havalimanı/bölge verisi
  (`src/data/airports.ts`) ve test verisi.
- Tasarım token'ları: `apps/mobile/src/theme/tokens.ts`. Bu dosyada renk, boşluk, köşe, tipografi, `MIN_TOUCH = 44` ve
  `MAX_FONT_SCALE` tanımlıdır.
- **Geçici kimlik**: nötr derin mavi birincil renk, yeşil yalnız "doğrulanmış fırsat" anlamında, sistem yazı tipi ve
  harf işareti "F". Marka kararı açık karar #4'te; `tasarim-ux` agent'ı katalog ve token'lar üzerinde çalışacak.
  Rakip sitelerden renk, logo, metin veya düzen alınmadı.

## Erişilebilirlik

- Bütün etkileşimli öğelerde `accessibilityRole` ve `accessibilityLabel` vardır. Filtre çipleri `checkbox`,
  segmentler `radio` rolündedir.
- Dokunma hedefleri en az 44 pt'dir. 320 px genişlikte takvim günü hücreleri yaklaşık 36 px genişliğindedir
  (WCAG 2.5.8 için gereken 24 px'in üstünde; yükseklik 44 px).
- Dinamik yazı boyutu açıktır, en fazla ×2 ile sınırlıdır. Sabit yükseklikli metin kutusu yoktur.
- Kontrast WCAG AA'yı karşılar. Bu, `src/theme/tokens.test.ts` ile test edilir (metin ≥4.5:1, form kenarlığı ≥3:1).
- 320 px'de yatay taşma yoktur. E2E her ekran görüntüsünde `scrollWidth` değerini denetler.
- Durum değişiklikleri ve sonuç sayısı `accessibilityLiveRegion="polite"` ile duyurulur.

## Testler

- Birim ve bileşen testleri (`pnpm --filter @firsatmeydani/mobile test`, jest-expo + Testing Library) şunları kapsar:
  fiyat kartı kırılımı, fırsat rozeti (yüzde yok, `verifiedDeal` false iken rozet yok), filtre panelleri, yolcu formu
  doğrulaması, PRICE_CHANGED ekranı, isConfirmed kuralı, Türkçe para/tarih biçimleri, mock senaryolar ve kontrast.
- api-client testleri (`pnpm --filter @firsatmeydani/api-client test`) Idempotency-Key üretimini ve yeniden kullanımını,
  başlıkları ve misafir jetonunu kapsar.
- **E2E (yerel, CI'da yok; Aşama 5'te eklenecek)** — Playwright, Expo web dışa aktarımı üzerinde:

  ```bash
  # 1) API (mock sağlayıcılar), örneğin 3100 portunda
  set -a && . ./.env && set +a && API_PORT=3100 pnpm dev:api
  # (CORS_ORIGINS içinde http://localhost:8091 olmalı)
  # 2) Web paketini bu API'ye bağlayıp üret ve sun
  cd apps/mobile
  EXPO_PUBLIC_API_URL=http://localhost:3100/v1 pnpm build
  pnpm serve:web            # http://localhost:8091
  # 3) Akışı koştur (Chromium kurulu olmalı: Playwright tarayıcı yolu PLAYWRIGHT_BROWSERS_PATH)
  pnpm e2e                  # E2E_WEB_URL, E2E_API_URL, E2E_DATE, E2E_SHOTS=0 ile ayarlanabilir

  # Live akış: paketi live kipte üret (API .env'inde PAYMENT_RETURN_URL_ALLOWLIST web kökenini içermeli)
  EXPO_PUBLIC_API_URL=http://localhost:3100/v1 EXPO_PUBLIC_BOOKING_API=live pnpm build
  pnpm serve:web
  pnpm e2e:live
  ```

  Mock akış: arama → sonuç → teklif detayı → yolcu bilgileri (önce boş gönderim hatası) → fiyat değişti → bir kez daha
  değişti → ödeme özeti → uygulama içi sandbox ödeme → "henüz kesin değil" → "Rezervasyonunuz kesinleşti" → fırsatlar
  → hesap.

  Live akış: üye kaydı (ikinci genişlikte giriş) → arama → sonuç → teklif detayı → yolcu bilgileri → fiyat değiştiyse
  onay → ödeme özeti → **API'nin sandbox checkout sayfası** → deneme kartı → banka doğrulaması → 303 dönüş → `isConfirmed` ile
  "kesinleşti" (FULFILLED) → iptal talebi → iade → bildirimler.

  Her iki akış 320 px ve 1280 px genişlikte, `deviceScaleFactor: 2` ile çalışır. Ekran görüntüleri
  `docs/ekran-goruntuleri/` klasörüne kaydedilir (`320-*`, `masaustu-*`, `live-320-*`, `live-masaustu-*`). Hata anında
  görüntü ve sayfa metni `apps/mobile/e2e/sonuclar/` klasörüne yazılır (git dışı). Kayıt ucu hız sınırlıdır (IP başına
  10 kayıt / 10 dk); live akış her koşuda tek hesap açar.

## Personel paneli (Aşama 5b)

Aynı Expo uygulamasında `/personel` altında (Hesap sekmesinde "Personel girişi"). Müşteri oturumundan ayrı istemci ve
ayrı jeton kullanır (`src/staff/session.ts`). **Personel jetonları yalnız bellekte tutulur**; SecureStore, AsyncStorage,
localStorage veya çereze yazılmaz. Sekme kapanınca/yenilenince oturum biter.

| Ekran                                                                                                                                                   | Yol                             | Roller (docs/YETKI_MATRISI.md)                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | -------------------------------------------------------- |
| Giriş → MFA kurulum (istemcide QR, gizli anahtar) → 10 kurtarma kodu (bir kez) / MFA doğrulama (TOTP veya kurtarma kodu)                                | `/personel`                     | Personel                                                 |
| Rezervasyonlar (arama, durum filtresi; e-posta her rolde maskeli)                                                                                       | `/personel/rezervasyonlar`      | Tümü                                                     |
| Rezervasyon ayrıntısı: kişisel veri (`pii.access` FULL/MASKED), durum geçmişi, ödemeler, iadeler, talepler, arka plan işleri, bildirimler, denetim      | `/personel/rezervasyonlar/[id]` | Tümü                                                     |
| Manuel çözüm (seçenekler `allowedResolutions`'tan, gerekçe ≥10, `expectedVersion`, CONFIRMED için PNR; 409 `BOOKING_VERSION_CONFLICT` → yenile + uyarı) | ayrıntı içinde                  | Operasyon, Yönetici                                      |
| İade talebi (tutar ≤ tahsil edilip iade edilmemiş, neden kodu, not)                                                                                     | ayrıntı içinde                  | Destek, Operasyon, Yönetici                              |
| Manuel inceleme kuyruğu + tükenmiş arka plan işleri                                                                                                     | `/personel/inceleme`            | Destek, Operasyon, Yönetici                              |
| İadeler (varsayılan filtre AWAITING_APPROVAL, PENDING, FAILED; onay/ret; talep eden onay düğmesini görmez)                                              | `/personel/iadeler`             | Operasyon, Finans, Yönetici (karar: Finans, Yönetici)    |
| İptal/değişiklik talepleri ve kararları (karar tablosu sunucuyla aynı)                                                                                  | `/personel/iptal-talepleri`     | Destek, Operasyon, Yönetici (karar: Operasyon, Yönetici) |
| Sağlayıcılar (durum, devre, gecikme; "Test verisi" rozeti)                                                                                              | `/personel/saglayicilar`        | Destek, Operasyon, Yönetici                              |
| Mutabakat (GG.AA.YYYY, en fazla 31 gün; test verisi)                                                                                                    | `/personel/mutabakat`           | Finans, Yönetici                                         |
| Denetim kayıtları (salt okunur)                                                                                                                         | `/personel/denetim`             | Yönetici                                                 |

Hatalar: 403 `FORBIDDEN` → "Bu ekran için yetkiniz yok"; 403 `MFA_REQUIRED` → oturum doğrulama adımına döner. Her hata
kutusu sunucunun `requestId` değerini gösterir; 429'da `Retry-After` dolana kadar "Tekrar dene" kapalıdır. Rolün
kapsamadığı düğmeler gösterilmez ama yetki her istekte sunucuda yeniden denetlenir.

Süresi dolan erişim jetonu (müşteri ve personel): Bearer'lı istek 401 alırsa yenileme jetonuyla **bir kez** yenilenir ve
istek tekrarlanır (eşzamanlı 401'ler tek yenilemeyi bekler). Yenileme olmazsa müşteri giriş ekranına, personel giriş
adımına yönlendirilir (`packages/api-client/src/refresh.ts`).

Uçtan uca: `pnpm --filter @firsatmeydani/mobile e2e:backoffice` (kök `.env` yüklü, API ve web paketi çalışıyor).
staff:create ile Operasyon + Finans (masaüstünde ayrıca Yönetici) hesapları açar, TOTP'yi testte hesaplar, manuel
çözüm + dört göz iade akışını 320 px ve 1280 px'de koşar. Ekran görüntüleri: `docs/ekran-goruntuleri/backoffice-*`.

## Bilinen eksikler

- Sözleşmede `/locations` ucu yok; havalimanı ve bölge listesi uygulamada sabit (`src/data/airports.ts`).
- Teklifte ülke veya `isInternational` bilgisi yok; pasaport zorunluluğu yerel havalimanı listesine göre belirlenir
  (bilinmeyen kod dış hat sayılır).
- Fırsat vitrini öğesinde (`DealItem`) fiyat kırılımı, sağlayıcı adı (yalnız `providerId`) ve iade koşulu yok. Kartta
  "kırılım ve koşullar teklif detayında" yazar.
- Web'de yenileme jetonu `localStorage`'da tutulur (native'de SecureStore). Canlı kullanımdan önce httpOnly çerezle
  oturum yönetimi değerlendirilmeli.
- Takvim kendi bileşenimiz; native tarih seçici kullanılmadı.
- Otel e2e akışı ve CI'da e2e koşusu yok (Aşama 5).
- Live'da fiyat değişimi zorla tetiklenemez (olasılıksal); kesin PRICE_CHANGED / PRICE_CHANGED_AGAIN senaryosu mock
  kipte test edilir.
- Personel oturumu bilerek yalnız bellekte: web'de sayfa yenilenince yeniden giriş + MFA gerekir.
- Backoffice e2e'si manuel inceleme kaydını SQL ile hazırlar (canlı API'de bunu tetikleyen bir uç yok; sağlayıcı
  zaman aşımı yalnız süreç içi testte zorlanabiliyor). Komut yalnız `_mobile/_test/_e2e` adlı veritabanına yazar.
