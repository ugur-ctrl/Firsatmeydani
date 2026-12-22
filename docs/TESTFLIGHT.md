# TestFlight iç testi (sunucusuz sürüm)

> **Durum: hazırlık.** Apple'a veya Expo'ya hiçbir şey yüklenmedi. Yüklemeyi Uğur kendi hesaplarıyla yapar.
> Bu sürüm mağazaya çıkmaz; amaç arayüzü, kaydırmayı, klavyeyi ve mikrofonu gerçek iPhone'da denemektir.

## Bu sürümde ne var

| Konu                       | Davranış                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------ |
| Uçuş, otel, fiyat, fırsat  | Cihazda üretilen kurgusal veri (`src/api/mock/mockCatalogApi.ts`); internet gerekmez |
| Üyelik, rezervasyon, ödeme | Cihaz içi taklit; gerçek para ve kart alanı yok                                      |
| Sesle arama                | Gerçek: açık onaydan sonra Apple'ın ses tanıma hizmeti (internet isteyebilir)        |
| Personel paneli            | Kapalı                                                                               |

Ayar: `EXPO_PUBLIC_CATALOG_API=mock` + `EXPO_PUBLIC_BOOKING_API=mock` (`apps/mobile/eas.json`, `testflight` profili).
CI aynı ayarlarla akışın tamamını çalıştırır ve web sunucusu dışına giden her isteği hata sayar.

**Test kullanıcılarına söyleyin:** gerçek kimlik, pasaport veya iletişim bilgisi girmesinler; uydurma bilgi yeterli.

## Yüklemeden önce karar

**Uygulama kimliği** (`app.json` → `ios.bundleIdentifier`) şu an `dev.firsatmeydani.mvp`. App Store Connect'e ilk
yüklemeden sonra o uygulama kaydı için değiştirilemez. Farklı bir kimlik istenirse önce burada değiştirilir.

## Gerekenler

- Etkin Apple Developer Program üyeliği ve ekipte uygulama kaydı/sertifika oluşturabilen bir rol (Account Holder veya
  Admin). Apple'ın onay bekleyen sözleşmeleri App Store Connect'te kabul edilmiş olmalı.
- Expo hesabı (expo.dev) ve Node 22 kurulu bir bilgisayar. Derleme Expo'nun sunucusunda yapılır; Mac gerekmez.

Apple parolası, doğrulama kodu ve `.p8` anahtarı **sohbete, depoya veya CI'a yazılmaz**; yalnız komutun kendi sorusuna
girilir.

## Yükleme (kendi bilgisayarınızda)

```bash
git clone https://github.com/ugur-ctrl/firsatmeydani.git && cd firsatmeydani
corepack enable && pnpm install
cd apps/mobile
npx eas-cli@latest login
npx eas-cli@latest init                 # Expo projesini oluşturur, app.json'a proje kimliğini yazar
git commit -am "Expo proje kimliği"     # eas.json, commit edilmemiş değişiklikle derlemeyi reddeder
npx eas-cli@latest build -p ios -e testflight --auto-submit
```

Son komut Apple hesabına giriş ister ve sertifikayı Expo'da oluşturmayı önerir. Derleme bitince App Store Connect'e
gönderir. Apple derlemeyi işledikten sonra App Store Connect → TestFlight → **Internal Testing** altında grup açıp
ekipten kişileri ekleyin; telefonda TestFlight uygulamasından kurulur.

- Derleme numarası her seferinde Expo'da kendiliğinden artar; görünen sürüm `app.json` → `version`.
- Uygulama adı App Store'da başkasınca alınmışsa araç geçici bir ad üretir; ad App Store Connect'ten sonra değiştirilir.
  Telefondaki ad bundan etkilenmez.
- Dış test kullanıcısı eklemek Apple'ın beta incelemesini ister. Sesle arama onay metni hukuk onayından geçmeden dış
  teste açılmamalıdır (`docs/GUVENLIK.md`, "Sesle arama").

## Telefonda bakılacaklar

1. Sohbetle arama: klavye açılınca yazı alanı görünüyor mu, "Konuşun" onayı ve Türkçe tanıma çalışıyor mu?
2. Mikrofon izni reddedilince mesaj ve "Ayarları aç" doğru mu?
3. Kartları sağa/sola kaydırma sayfa kaydırmasıyla çakışıyor mu?
4. Favori → uygulamayı kapat/aç → teklif hâlâ açılıyor mu?
5. Rezervasyon, fiyat değişikliği ve deneme ödeme adımları; büyük yazı boyutu ve koyu tema.

## Sınırlar

- Sunucusuz sürüm API'yi, veritabanını ve gerçek ağ hatalarını sınamaz; onlar CI'daki API'li akışla sınanır.
- iOS derlemesi bu depoda uçtan uca denenmedi: yalnız Xcode projesinin üretimi ve iOS JavaScript paketi doğrulandı.
