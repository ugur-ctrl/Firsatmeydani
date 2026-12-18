# 01 — Yasal satıcı / acente modeli ve biletleme yetkisi

Hazırlanma: 18.12.2026 · Hazırlayan: hukuk-arastirma agent · Durum: araştırma notu. Hukuki tavsiye değildir; her bulgunun hukuk danışmanıyla doğrulanması gerekir.

> **Yöntem notu:** Bu oturumda WebFetch erişimi alan adı düzeyinde engelliydi (mevzuat.gov.tr ve alomaliye.com "ENOTFOUND" verdi). Aşağıdaki bulgular WebSearch sonuç özetlerinden alındı; birincil metinlerin tamamı açılıp okunamadı. Bütün bağlantılara 18.12.2026'da erişildi. Mevzuat metinleri resmi kaynaktan (mevzuat.gov.tr, resmigazete.gov.tr) yeniden okunmalı. Bu oturumda mevzuat.gov.tr'ye erişim yoktu. Erişim açılmadan güncel konsolide metin doğrulanamaz.

## Kısa özet

- **Yasal dayanak:** 1618 sayılı Seyahat Acentaları ve Seyahat Acentaları Birliği Kanunu (kabul 14.09.1972, RG 28.09.1972/14320). md.2'ye göre seyahat acentaları Bakanlıkça verilen işletme belgesiyle kurulur. Uygulama yönetmeliğine göre TÜRSAB üyeliği zorunludur.
- **Yönetmelik:** Seyahat Acentaları Yönetmeliği (RG 05.10.2007/26664). Son görülen değişiklik RG 26.07.2024/32613'tür ve yayımı tarihinde yürürlüğe girmiştir. Bu değişiklikle acentaların **belgesiz konaklama tesisleri ile konutların satış ve pazarlamasını yapması engellendi**. Ayrıca md.14/2'ye kamu kurumları, acentalar ve aracı hizmet sağlayıcılar arasında veri paylaşımı ibaresi eklendi.
  - Otel envanterini doğrudan etkiler: tesis belgesi doğrulanmadan otel listelenmemeli. Bkz. 03.
- **1618'deki 2025 değişikliği:** 7565 sayılı Kanun (kabul 20.11.2025, RG 05.12.2025) 1618'e bir geçici madde ekledi. Kaynaktaki özete göre bu madde 2025 yılı aidatıyla ilgilidir. Aynı paket belgesiz konaklama ilanlarına ilan başına 25.000 TL idari para cezası getirdi; bu ceza ilanı veren konaklama işletmesine uygulanır. Acentaları doğrudan kapsayıp kapsamadığı **doğrulanmadı**.
- **Maliyet ve teminat:** Kamuya açık rakamlar dağınık ve birbiriyle çelişiyor. Kesin rakam için TÜRSAB/KTB'nin güncel duyurusu gerekir (aşağıdaki tablo).
- **IATA:** Türkiye'de BSP akreditasyonu kademeli bir yapıdadır: GoLite, GoStandard ve GoGlobal. GoLite yalnız IATA EasyPay veya müşteri kartıyla biletleme yapar ve finansal şartları asgari düzeydedir. GoStandard'da yerel BSP finansal kriterleri ve teminat uygulanır. Bir IATA belgesinde asgari teminat **TRY 1.250.000** olarak geçiyor. Bu rakamın Türkiye bölümüne ait olup olmadığı **doğrulanmadı**.
- **IATA'sız yol:** Konsolidatör veya API toplayıcının kendi akreditasyonuyla bilet kesmesi. Sabre de IATA/ARC'sız acentanın bir host acenta veya konsolidatör şemsiyesi altında çalışabileceğini belirtiyor.
- **Açık soru:** Yalnız internetten uçak bileti ve otel satan bir platformun 1618 kapsamında "seyahat acentalığı" sayılıp sayılmadığı kaynaklarda açıkça bulunamadı. Bu soru ve Yönetmelik md.6'daki "seyahat acentalığı sayılmayan hizmetler" metni bu oturumda okunamadı. Hukuk danışmanının ilk yanıtlaması gereken soru budur.

## Seçenekler

| #   | Model                                                                                           | Kim satıcı (MoR)? | Tahmini süre                                                                                                         | Maliyet (kaynaklı)                                                                                                                                                      | Risk ve not                                                                                                                                                                                                                                                   |
| --- | ----------------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A   | **Kendi şirketi + TÜRSAB işletme belgesi + konsolidatör/toplayıcı üzerinden biletleme**         | Fırsatmeydanı     | Belge için kamuya açık resmi süre bulunamadı (**doğrulanmadı**). Konsolidatör sözleşmesi buna paralel ilerleyebilir. | TÜRSAB giriş ödentisi 649.278,99 TL, Bakanlık belge bedeli 44.000 TL, yıllık aidat 32.463,96 TL (danışmanlık sitesi, 2026; **doğrulanmadı**). Teminat: aşağıya bakınız. | Kontrol tam olarak bizde. Biletleme konsolidatöre bağımlı ve konsolidatör marjı var. Pek çok tedarikçi bu yapıyı önkoşul olarak ister.                                                                                                                        |
| B   | **A + IATA akreditasyonu (GoLite veya GoStandard)**                                             | Fırsatmeydanı     | IATA süresi **doğrulanmadı**. Önce A gerekir.                                                                        | GoStandard: asgari TRY 1.250.000 teminat (Türkiye'ye ait olduğu **doğrulanmadı**), yıllık mali tablolar. GoLite: nakit tesis yok, asgari finansal şart.                 | Uzun vadede marj ve kontrol en yüksek. BSP raporlama ve mutabakat yükü getirir. MVP için muhtemelen erken.                                                                                                                                                    |
| C   | **Lisanslı bir acentayla ortaklık: acenta satıcı olur, platform teknoloji ve pazarlama sağlar** | Ortak acenta      | Sözleşme süresine bağlı (**doğrulanmadı**)                                                                           | Gelir paylaşımı (**doğrulanmadı**)                                                                                                                                      | En hızlı canlıya çıkış yolu olabilir. Ancak platformun 1618 anlamında "acentalık faaliyeti" yapıp yapmadığı, aracı hizmet sağlayıcı (6563/2022 Yönetmelik) niteliği, KVKK rolleri (veri sorumlusu ya da işleyen) ve fon akışı (6493) hukuken netleştirilmeli. |
| D   | **Affiliate / yönlendirme** (ör. Booking.com Managed Affiliate)                                 | Tedarikçi         | Kısa                                                                                                                 | Komisyon (**doğrulanmadı**)                                                                                                                                             | 01 dokümanındaki "işlem platformu" hedefiyle uyumsuz: ödeme ve rezervasyon bizde olmaz. Yalnız geçici gelir modeli olarak düşünülebilir.                                                                                                                      |

### Teminat ve ücret verileri (çelişkili)

| Kalem                        | Değer                                                                                                        | Kaynak                  | Durum                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Kuruluş teminatı A/B/C grubu | 7.000 / 6.000 / 5.000 TL; her şube için %25. Kesin ve süresiz teminat mektubu ya da şirket hesabından nakit. | KTB YİGM hizmet sayfası | Eski görünüyor. Teminatın VUK mük. 298 oranıyla yeniden değerlendirildiği bir ikincil kaynakta geçiyor. **Doğrulanmadı.** |
| A grubu teminatı             | ~150.000 TL                                                                                                  | digiholly.com (tahmini) | Güvenilir değil                                                                                                           |
| TÜRSAB giriş ödentisi 2026   | 649.278,99 TL                                                                                                | k2yetkibelgesi.com.tr   | **Doğrulanmadı**                                                                                                          |
| İşletme belgesi bedeli       | 44.000 TL                                                                                                    | aynı                    | **Doğrulanmadı**                                                                                                          |
| Yıllık aidat                 | 32.463,96 TL                                                                                                 | aynı                    | **Doğrulanmadı**. 7565 SK geçici maddesi ayrıca kontrol edilmeli.                                                         |

### Başvuru akışı (ikincil kaynaklar)

1. Tüzel kişilik (Ltd. veya A.Ş.) kurulur.
2. Bakanlıktan unvan uygunluğu alınır. Tebliğden itibaren 30 gün içinde TÜRSAB'a başvurulur.
3. TÜRSAB, başvurunun sonucunu Bakanlığa bildirir. Bakanlık eksik belge bildirirse TÜRSAB bunu başvurana iletir.
4. Ek şartlar: müstakil işyeri, nitelikli personel (ör. yabancı dil ve enformasyon belgesi) ve ilgili belgeler (**doğrulanmadı**).

## Kaynaklar (erişim 18.12.2026)

- 1618 sayılı Kanun, unvan ve madde özetleri: https://www.lexpera.com.tr/resmi-gazete/metin/seyahat-acentalari-ve-seyahat-acentalari-birligine-dair-kanun-14320-1618 · https://alomaliye.com/1972/09/28/1618-sayili-kanun/
- Seyahat Acentaları Yönetmeliği (TÜRSAB kopyası): https://www.tursab.org.tr/assets/assets/uploads/yonetmelikler/seyahat-acentalari-yonetmeligi.pdf · https://www.lexpera.com.tr/mevzuat/yonetmelikler/seyahat-acentalari-yonetmeligi
- 26.07.2024/32613 değişikliği: https://www.alomaliye.com/2024/07/26/seyahat-acentalari-yonetmeliginde-degisiklik-26-07-2024/ · https://tim.org.tr/tr/seyahat-acentalari-belgesiz-konaklama-tesisi-ile-konutlarin-satis-ve-pazarl
- 7565 sayılı Kanun (RG 05.12.2025): https://www.alomaliye.com/2025/12/01/7365-sayili-vakiflar-kanunu-ile-bazi-kanunlarda-degisiklik-yapilmasina-dair-kanun/ · https://www.dunya.com/gundem/vakiflar-ve-turizmde-koklu-degisiklikler-belgesiz-ilana-25-bin-lira-ceza-geliyor-haberi-806197
- KTB işletme belgesi talebi (teminat): https://yigm.ktb.gov.tr/yazdir?DEE3B32781A67A9A0E4A8C07CAD2AB0B
- TÜRSAB yeni işletme belgesi: https://www.tursab.org.tr/yeni-isletme-belgesi-basvurusu · https://www.tursab.org.tr/application-for-new-business-certificate
- Ücretler (ikincil): https://www.k2yetkibelgesi.com.tr/tursab-belgesi/ · https://digiholly.com/blog/tursab-belgeli-seyahat-acentesi-kurmak-maliyetler/
- IATA akreditasyonu: https://www.iata.org/en/services/travel-agency-program/accreditation-travel/ · Türkiye PAX şartları: https://www.iata.org/en/services/travel-agency-program/accreditation-travel/country-requirements/a52w0000000fxthaaq/pax/ · teminat geçen belge: https://www.iata.org/en/fmc-documents/5e3a5267-a9a5-47e0-920c-69c126123870
- Konsolidatör üzerinden biletleme (genel): https://altexsoft.com/blog/airline-consolidator · Sabre SSS (host acenta): https://developer.sabre.com/guides/travel-agency/faqs

## Açık sorular (hukuk danışmanı / Uğur)

1. Yalnız online uçak bileti ve otel satışı 1618 md.1 ve Yönetmelik md.6 karşısında acentalık belgesi gerektiriyor mu? Model C'de platformun hukuki niteliği nedir?
2. Güncel teminat tutarı ve yeniden değerleme yöntemi nedir? 2026 TÜRSAB ödentisi ve 7565 SK geçici maddesinin 2026'ya etkisi nedir?
3. Belge başvurusunun ortalama sonuçlanma süresi (kamuya açık veri yok).
4. IATA GoLite Türkiye'de mevcut ve uygulanabilir mi? Türkiye için güncel asgari teminat tutarı nedir?
5. Model C'de müşteri sözleşmesinin tarafı, fatura düzenleyen, KVKK veri sorumlusu ve chargeback muhatabı kim olacak?
6. 2024 değişikliği gereği otel tedarikçisinden gelen tesislerin KTB belgesi nasıl doğrulanacak? Tedarikçi garanti veriyor mu?
