# 03 — Otel envanteri: bed bank, toptancı ve bağlantı şirketleri

Hazırlanma: 18.12.2026 · Durum: araştırma notu. Ticari şartlar teyit edilmedi. Hiçbir sağlayıcıyla iletişime geçilmedi.
Yöntem: Bulgular WebSearch sonuç özetlerinden alındı; WebFetch engelliydi. Bütün bağlantılara 18.12.2026'da erişildi.

## Kısa özet

- Büyük bed bank'lerin hepsi canlı erişimi **ticari sözleşme ve sertifikasyon** şartına bağlıyor:
  - Hotelbeds: ticari anlaşma olmadan sertifikasyon tamamlanamaz ve canlı kimlik bilgisi verilmez.
  - WebBeds: ticari anlaşma ve teknik onay şartı.
  - Booking.com Demand API: yalnız Managed Affiliate Partner olanlar için.
  - Expedia Rapid: B2B ve B2C için ayrı lansman gereksinimleri.
  - RateHawk: kayıt, ücretsiz API anahtarı ve sertifikasyon; yine de partner tipine göre onay.
- **Fiyat modeli:** Net fiyat (biz marj ekleriz) veya komisyonlu fiyat (son satış fiyatı belli, komisyon içinde). Hotelbeds'te hangisinin uygulanacağı sözleşmeye bağlı.
- **Türkiye:**
  - San TSG/Paximum: Sejour Gateway ile 100+ DMC ve global sağlayıcıları toplayan B2B pazaryeri.
  - Bedboxx: Antalya merkezli bed bank (ikincil kaynak).
  - TravelDistro: tek API ile 33 ortak (basın bülteni).
  - Otellerle doğrudan sözleşme için kanal yöneticileri: HotelRunner 150+ OTA'ya bağlandığını söylüyor.
- **Mevzuat etkisi:**
  - 26.07.2024 yönetmelik değişikliğiyle acentaların **belgesiz konaklama tesislerini satması engellendi**. Kanonik katalogda tesis belge numarası veya belge durumu alanı gerekebilir.
  - Konaklama vergisi oranı hizmet tarihine göre belirlenir. Ayrıntı için bkz. 05.
- **Akış ve hold:**
  - Hotelbeds: rate key `RECHECK` ise önce CheckRate, `BOOKABLE` ise doğrudan rezervasyon. Kamuya açık bir "hold" modu bulunamadı.
  - Expedia Rapid: Property Collect'te Rapid yalnız SCA durumlarında satıcı (MoR).

## Seçenekler

| Sağlayıcı                                                         | Tür                            | Erişim şartı                                                                          | Fiyat modeli                                                           | Hold / reprice                                                     | Not                                                                                                                       |
| ----------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| **Hotelbeds (APItude)**                                           | Bed bank                       | Test erişimi ücretsiz (ikincil). Canlı için ticari anlaşma ve sertifikasyon şart.     | Net veya komisyonlu, sözleşmeye bağlı                                  | Availability → (RECHECK ise) CheckRate → Booking. Hold bulunamadı. | Sertifikasyon, sözleşmede anlaşılan akışa göre uyarlanıyor.                                                               |
| **WebBeds**                                                       | Bed bank                       | Ticari anlaşma ve teknik onay                                                         | **Doğrulanmadı**                                                       | **Doğrulanmadı**                                                   | —                                                                                                                         |
| **RateHawk / ETG API v3**                                         | B2B toptancı                   | Kayıt, ücretsiz anahtar, sertifikasyon. Partner tipi ve hacme göre onay (ikincil).    | Net fiyat (ikincil). Bağlantı ücretsiz (RateHawk blogu).               | **Doğrulanmadı**                                                   | Kimlik doğrulama yöntemi kaynaklarda çelişkili.                                                                           |
| **Expedia Rapid**                                                 | OTA toptan                     | Partner sözleşmesi; B2C lansman gereksinimleri                                        | Expedia Collect (ödeme rezervasyonda Expedia'ya) veya Property Collect | **Doğrulanmadı**                                                   | MoR Expedia ise kart düzenlemelerine ilişkin gösterim kuralı var. PCI AoC istenebilir (ikincil).                          |
| **Booking.com Demand API**                                        | OTA affiliate                  | Managed Affiliate Partner sözleşmesi; Partner Centre'a hesap yöneticisi erişim verir. | Komisyon **doğrulanmadı**                                              | **Doğrulanmadı**                                                   | Üçüncü taraf: self-serve yok, yeni ortak onboarding'i durdurulmuş, rezervasyon ayrı onay gerektiriyor (**doğrulanmadı**). |
| **Paximum (San TSG)**                                             | Türk B2B pazaryeri / toplayıcı | Kayıt ve Paximum ekibiyle bağlantı (ikincil)                                          | **Doğrulanmadı**                                                       | **Doğrulanmadı**                                                   | Yerel DMC envanteri (Sejour Gateway), Türkiye kıyı otelleri için güçlü olabilir.                                          |
| **TravelDistro**                                                  | Türk B2B API toplayıcı         | Ön ödemeli bakiye (bülten)                                                            | **Doğrulanmadı**                                                       | **Doğrulanmadı**                                                   | Tek kaynak (basın bülteni)                                                                                                |
| **Bedboxx**                                                       | Antalya merkezli bed bank      | **Doğrulanmadı**                                                                      | **Doğrulanmadı**                                                       | **Doğrulanmadı**                                                   | Tek ikincil kaynak                                                                                                        |
| **Doğrudan otel sözleşmesi + kanal yöneticisi** (HotelRunner vb.) | Doğrudan                       | Her otelle ayrı sözleşme; kanal yöneticisinde "OTA" olarak bağlanma                   | Komisyon veya net, otelle anlaşmaya bağlı                              | Envanter otelin elinde                                             | Ölçeklemesi yavaş; marjı yüksek. HotelRunner'ın OTA'lara dağıtım ortağı rolü belirsiz.                                    |

### Değerlendirme notları (karar değil)

- **MVP için:** Bir global bed bank ve bir yerel toplayıcı kombinasyonu, hem şehir otelleri hem kıyı ve tatil köylerini kapsayabilir. Hangi sağlayıcının hangi bölgede güçlü olduğu kamuya açık kaynaklardan doğrulanamadı.
- **Fiyat modeli:** Net fiyat modelinde fatura, KDV ve konaklama vergisi akışı bizim üzerimize gelir. Komisyonlu modelde tahsilat ve MoR tedarikçide kalabilir. Seçim 04 (ödeme) ve 05 (fatura) ile birlikte yapılmalı.
- **Fiyat eşitliği:** Fırsat vitrini fiyat geçmişi gösterecekse, tedarikçi sözleşmelerinde fiyat gösterme, rate parity veya "public rate" kısıtları olabilir (**doğrulanmadı**). Sözleşmede sorulmalı.

## Kaynaklar (erişim 18.12.2026)

- Hotelbeds: https://developer.hotelbeds.com/documentation/hotels/booking-api/workflow · https://developer.hotelbeds.com/documentation/hotels/knowledge-base/best-practices/ · https://developer.hotelbeds.com/documentation/hotels/knowledge-base/pricing-models · https://developer.hotelbeds.com/documentation/activities/knowledge-base/certification · https://discover.bedsonline.com/legal-statement · ikincil: https://www.vervotech.com/hub/integrations/apitude-api/
- WebBeds: https://www.webbeds.com/buyers/support/
- RateHawk: https://www.ratehawk.com/journey/api/ · https://blog.ratehawk.com/meet-the-platforms-that-supercharge-ratehawk/ · ikincil: https://www.zentrumhub.com/blog/ratehawk-hotel-api-guide/
- Expedia Rapid: https://developers.expediagroup.com/rapid/setup/launch-requirements/b2c-standalone · https://developers.expediagroup.com/rapid/lodging/booking/property-collect · https://developers.expediagroup.com/supply/lodging/docs/booking_apis/reservations/learn/bus_models/
- Booking.com Demand API: https://developers.booking.com/demand/docs/getting-started/prerequisites · https://developers.booking.com/demand/docs/development-guide/authentication · ikincil: https://supergood.ai/api-report-card/booking-com
- San TSG / Paximum: https://santsg.com/en/products/paximum · https://santsg.com/wp-content/uploads/2023/10/SanTSG-Presentation.pdf
- TravelDistro (bülten): https://www.wboc.com/online_features/press_releases/traveldistro-launches-t-rkiyes-first-api-first-b2b-travel-marketplace-unifying-six-verticals/article_4ef46893-0232-5834-ba40-909c49a5671c.html
- HotelRunner: https://hotelrunner.com/products/channel-manager/ · https://hotelrunner.com/integrations/
- Belgesiz tesis yasağı: https://tim.org.tr/tr/seyahat-acentalari-belgesiz-konaklama-tesisi-ile-konutlarin-satis-ve-pazarl

## Açık sorular

1. Hangi bed bank Türk tüzel kişiyle ve TRY faturalamayla çalışıyor? Ön ödeme mi, kredi limiti mi, teminat mı istiyor?
2. Tedarikçiler KTB belgesi olmayan tesisleri filtreleyebiliyor mu? Belge numarasını API'de dönüyorlar mı?
3. İptal politikası, cezalar ve "non-refundable" tarifeler API'de makine tarafından okunabilir biçimde mi geliyor?
4. Hotelbeds ve RateHawk'ta yeniden fiyatlama (reprice) ile rezervasyon arasındaki fiyat geçerlilik süresi ne kadar?
5. Fiyat geçmişi ve indirim gösterimine tedarikçi sözleşmelerinde kısıt var mı?
