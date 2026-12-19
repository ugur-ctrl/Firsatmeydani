# apps/mobile — Fırsatmeydanı mobil ve web uygulaması

Expo SDK 58, Expo Router, react-native-web, TypeScript. Kurulum, komutlar ve mock/live anahtarı için kök
[README](../../README.md#mobil-ve-web-uygulama) dosyasına, ekran akışı ve kurallar için
[docs/EKRAN_AKISI.md](../../docs/EKRAN_AKISI.md) dosyasına bakın.

| Yol                   | İçerik                                                               |
| --------------------- | -------------------------------------------------------------------- |
| `app/`                | Expo Router ekranları (dosya = rota)                                 |
| `src/i18n/tr.ts`      | **Tüm arayüz metinleri** (tek katalog)                               |
| `src/theme/tokens.ts` | **Tasarım token'ları** (renk, boşluk, tipografi, dokunma hedefi)     |
| `src/api/booking.ts`  | Mock/live tek anahtar (`EXPO_PUBLIC_BOOKING_API`)                    |
| `src/api/mock/`       | Sözleşmeye uyan cihaz içi rezervasyon/ödeme mock'u ve senaryolar     |
| `src/components/`     | UI temel bileşenleri, fiyat kartı, fırsat rozeti, filtreler, durum   |
| `src/features/`       | Arama formları, rezervasyon formu ve akışı, filtre mantığı           |
| `src/lib/`            | Biçimleme (TR para/tarih), tarihler, yolcu doğrulama, hata metinleri |
| `e2e/run.mjs`         | Playwright uçtan uca akış + ekran görüntüleri                        |

Expo CLI komutları `EXPO_OFFLINE=1` ile çalışır (bu ortamda api.expo.dev erişilemiyor). Expo hesabı, EAS build veya
mağaza yayını yapılmaz.
