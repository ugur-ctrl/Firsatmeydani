# TestFlight iç testi (sunucusuz sürüm)

> **Durum: hazırlık.** Apple'a hiçbir şey yüklenmedi. Yüklemeyi Uğur, GitHub'daki düğmeyle başlatır.
> Bu sürüm mağazaya çıkmaz; amaç arayüzü, kaydırmayı, klavyeyi ve mikrofonu gerçek iPhone'da denemektir.

## Bu sürümde ne var

| Konu                       | Davranış                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------ |
| Uçuş, otel, fiyat, fırsat  | Cihazda üretilen kurgusal veri (`src/api/mock/mockCatalogApi.ts`); internet gerekmez |
| Üyelik, rezervasyon, ödeme | Cihaz içi taklit; gerçek para ve kart alanı yok                                      |
| Sesle arama                | Gerçek: açık onaydan sonra Apple'ın ses tanıma hizmeti (internet isteyebilir)        |
| Personel paneli            | Kapalı                                                                               |

Ayar: `EXPO_PUBLIC_CATALOG_API=mock` + `EXPO_PUBLIC_BOOKING_API=mock` (`.github/workflows/testflight.yml`).
CI aynı ayarlarla akışın tamamını çalıştırır ve web sunucusu dışına giden her isteği hata sayar.

**Test kullanıcılarına söyleyin:** gerçek kimlik, pasaport veya iletişim bilgisi girmesinler; uydurma bilgi yeterli.

## Yüklemeden önce karar

**Uygulama kimliği** (`app.json` → `ios.bundleIdentifier`) şu an `dev.firsatmeydani.mvp`. App Store Connect'e ilk
yüklemeden sonra o uygulama kaydı için değiştirilemez. Farklı bir kimlik istenirse önce burada değiştirilir.

## Kurulum: bir kez, yalnız telefonla (Safari)

Bilgisayar, Mac veya Expo hesabı gerekmez; derleme GitHub'ın Mac sunucusunda yapılır. Anahtarlar **yalnız GitHub'ın
gizli alanına** girilir; sohbete, depoya veya e-postaya yazılmaz.

1. **Uygulama kimliği:** developer.apple.com → Account → Identifiers → + → App IDs → App. Bundle ID (Explicit):
   `dev.firsatmeydani.mvp`. Ek yetenek seçmeyin.
2. **Uygulama kaydı:** appstoreconnect.apple.com → Apps → + → New App. Platform iOS, dil Türkçe, az önceki Bundle ID,
   SKU `firsatmeydani-mvp`. Ad başkasınca alınmışsa "Fırsatmeydanı Test" gibi bir ad yazın; telefondaki ad değişmez.
3. **API anahtarı:** App Store Connect → Users and Access → Integrations → App Store Connect API → Team Keys → +.
   Rol **Admin** (Apple'ın dağıtım sertifikasını bulutta oluşturabilmesi için). `.p8` dosyası **yalnız bir kez**
   indirilir. Sayfadaki **Issuer ID** ve **Key ID** değerlerini not edin.
4. **Takım kimliği:** developer.apple.com → Account → Membership details → **Team ID**.
5. **GitHub gizli alanı:** depo → Settings → Environments → New environment → adı `testflight`. "Deployment branches"
   için yalnız `main`'i seçin, "Required reviewers"a kendinizi ekleyin. Sonra "Environment secrets" altına:

   | Ad               | Değer                                                                                  |
   | ---------------- | -------------------------------------------------------------------------------------- |
   | `ASC_API_KEY_P8` | `.p8` dosyasının tüm metni (Dosyalar uygulamasında uzantıyı `.txt` yapınca açılabilir) |
   | `ASC_KEY_ID`     | Key ID                                                                                 |
   | `ASC_ISSUER_ID`  | Issuer ID                                                                              |
   | `APPLE_TEAM_ID`  | Team ID                                                                                |

Admin anahtarı güçlüdür: iç test bitince veya şüphe halinde App Store Connect'ten iptal edin (Revoke).

## Her yükleme

1. GitHub → Actions → **TestFlight** → Run workflow → dal `main`. İstenince onaylayın (hazırlık ve yükleme adımlarında).
2. İş yeşil bitince Apple derlemeyi işler; App Store Connect → TestFlight'ta görünür.
3. İlk seferde TestFlight → Internal Testing → + ile grup açıp kendinizi ekleyin.
4. iPhone'a App Store'dan **TestFlight** uygulamasını kurun, davet edilen Apple hesabıyla açıp uygulamayı yükleyin.

- Derleme numarası her çalıştırmada kendiliğinden artar; görünen sürüm `app.json` → `version`.
- Yükleme "yalnız iç test" olarak işaretlenir: bu derleme dış teste veya mağazaya gönderilemez.
- İç test kullanıcısı, App Store Connect ekibinizdeki kişidir. Dış test Apple'ın beta incelemesini ister; sesle arama
  onay metni hukuk onayından geçmeden açılmamalıdır (`docs/GUVENLIK.md`, "Sesle arama").

## Güvenlik

- Derleme işi (npm paketlerinin çalıştığı yer) anahtarları görmez; anahtarlar yalnız imzalama ve yükleme işindedir.
- İş yalnız `main`'den, elle ve `testflight` ortamının onayıyla yükler. Çatal (fork) istekleri anahtarlara erişemez.
- Depo herkese açıktır: iş günlükleri ve bir gün saklanan derleme arşivi görülebilir. İçlerinde sır yoktur.

## Telefonda bakılacaklar

1. Sohbetle arama: klavye açılınca yazı alanı görünüyor mu, "Konuşun" onayı ve Türkçe tanıma çalışıyor mu?
2. Mikrofon izni reddedilince mesaj ve "Ayarları aç" doğru mu?
3. Kartları sağa/sola kaydırma sayfa kaydırmasıyla çakışıyor mu?
4. Favori → uygulamayı kapat/aç → teklif hâlâ açılıyor mu?
5. Rezervasyon, fiyat değişikliği ve deneme ödeme adımları; büyük yazı boyutu ve koyu tema.

## Sınırlar

- Sunucusuz sürüm API'yi, veritabanını ve gerçek ağ hatalarını sınamaz; onlar CI'daki API'li akışla sınanır.
- İmzalama ve Apple'a yükleme adımı, hesap bilgisi gerektirdiği için ilk gerçek çalıştırmada sınanacaktır.
