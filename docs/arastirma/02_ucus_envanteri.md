# 02 — Uçuş envanteri: GDS, konsolidatör, toplayıcı ve havayolu doğrudan API'leri

Hazırlanma: 18.12.2026 · Durum: araştırma notu. Ticari şartların hiçbiri sağlayıcıyla teyit edilmedi. Hiçbir sağlayıcıyla iletişime geçilmedi.
Yöntem: Bulgular WebSearch sonuç özetlerinden alındı; WebFetch bu oturumda engelliydi. Bütün bağlantılara 18.12.2026'da erişildi.

## Kısa özet

- **Amadeus Self-Service kapandı.** Amadeus for Developers'ın self-service bölümü Şubat 2026'da duyuruldu ve 17.07.2026'da kapatıldı: anahtarlar devre dışı, SDK depoları arşivlendi. Kurumsal (Enterprise) API'ler devam ediyor; erişim başvuruya bağlı ve ticari sözleşme gerektiriyor. 01/02 dokümanlarında örtük olarak düşünülmüş olabilecek "hızlı sandbox" yolu artık yok.
- **THY dağıtım maliyeti:** THY, 01.05.2026'dan itibaren **GDS EDIFACT kanalından yapılan her bilete 30 USD ek ücret** uyguluyor. TKCONNECT UI, API (NDC) ve aggregator kanallarında bu ek ücret yok (THY TKCONNECT sayfaları). Türkiye pazarında klasik GDS'i THY için maliyetli kılıyor; NDC veya aggregator tercihini güçlendiriyor.
- **Pegasus:** Resmi geliştirici portalı var: devportal.flypgs.com (SSR, iade, reissue, biletleme olayları). NDC içeriği Amadeus, Travelfusion, Duffel ve HitchHiker gibi teknoloji ortaklarıyla da dağıtılıyor.
- **AJet:** Atlas, AJet NDC 24.1 bağlantısında canlıya geçen ilk ortak (Ağustos 2026 haberi). AJet'in kamuya açık doğrudan geliştirici portalı bulunamadı.
- **Toplayıcılar:** Duffel (self-serve, işlem başı ücret, hold ve pay-later desteği), Travelfusion (LCC ağırlıklı, lisans sözleşmesiyle), Kiwi Tequila (seçili ortaklar; erişim belirsiz).
- **Türkiye'deki konsolidatörler:** Kamuya açık, doğrulanabilir API ve şart bilgisi çok az. Biletbank'ın AERTiCKET grubuna geçtiği bir satıcı sayfasında geçiyor (**doğrulanmadı**). TravelDistro "Türkiye'nin ilk API-first B2B pazaryeri" olarak bir basın bülteninde geçiyor (**doğrulanmadı**).

## Seçenekler

| Seçenek | Erişim şartı | Maliyet yapısı (kaynaklı) | Onboarding süresi | Hold / biletleme | Not |
|---|---|---|---|---|---|
| **Amadeus Enterprise** | Kurumsal sözleşme. Self-service 17.07.2026'da kapandı. | **Doğrulanmadı** | **Doğrulanmadı** | GDS PNR + TTL (OPW uyarı / OPC iptal). Biletleme için IATA veya host gerekir. | THY EDIFACT bileti +30 USD. Pegasus NDC içeriği Amadeus'ta da var. |
| **Sabre (Dev Studio)** | Acenta PCC'si; OTA'lara genellikle iPCC. IATA/ARC'sız acenta host veya konsolidatör üzerinden çalışabilir. | **Doğrulanmadı** | Sabre: "birkaç ay sürebilir" | GDS PNR + TTL | Hesap yöneticisi gerekir. |
| **Travelport (JSON API)** | PCC Access Group, OAuth2. Akreditasyon ve kayıtlı şirket şartı. | **Doğrulanmadı** | Üretime geçişte zorunlu sertifikasyon ve 15 iş günü ön bildirim (ikincil kaynak, **doğrulanmadı**) | GDS + NDC | — |
| **THY TKCONNECT (NDC, doğrudan API)** | Agency Portal'da "Manager" rolüyle NDC API talebi. Ön başvuru formu 2 adımlı. Şema değiştirilmemiş IATA NDC. | GDS ek ücreti yok. Diğer ücretler **doğrulanmadı**. TKCONNECT'te DCRC muafiyeti var. | **Doğrulanmadı** | NDC OrderCreate/OrderView. Hold (ödemesiz order) koşulları **doğrulanmadı**. | Başvuru için büyük olasılıkla acenta kimliği gerekir (**doğrulanmadı**). |
| **Pegasus devportal / NDC** | NDC satış ekibiyle anlaşma (portal metni) | **Doğrulanmadı** | **Doğrulanmadı** | Portalda biletleme, iade ve reissue olay API'leri | Aggregator üzerinden de erişilebilir. |
| **AJet (Atlas üzerinden NDC 24.1)** | Atlas ile sözleşme | **Doğrulanmadı** | **Doğrulanmadı** | Dinamik fiyat, ek hizmetler, satış sonrası işlemler (Atlas iddiası) | Doğrudan AJet API'si bulunamadı. |
| **Duffel** | Self-serve hesap, test modu | Kamuya açık sayfa: sipariş başı ücret. Üçüncü taraf özetleri: ~3 USD/sipariş, managed content için +%1, ücretli ek hizmet başı 2 USD, 1500:1 arama/rezervasyon oranı üstünde arama başı 0,005 USD, kur dönüşümünde %2 (**doğrulanmadı**, duffel.com/pricing'den teyit edilmeli) | Self-serve (kısa). Canlı süre **doğrulanmadı**. | **Hold order:** `payment_required_by` sonrası yer bırakılır. `price_guarantee_expires_at` null ise fiyat ödeme anına kadar değişebilir. | Türk tüzel kişiye canlı hizmet verip vermediği ve THY/Pegasus kapsamı **doğrulanmadı**. Pegasus sayfası mevcut. |
| **Travelfusion** | Lisans sözleşmesi imzalanmadan entegrasyon yok | Üçüncü taraf: yıllık ~2.000 EUR lisans veya rezervasyon başı ~5 USD (**doğrulanmadı**) | **Doğrulanmadı** | LCC'lerde anında biletleme. tfPay veya tfMerchant (Travelfusion satıcı olarak) seçeneği. | 360+ LCC iddiası. Pegasus NDC'yi destekliyor. |
| **Kiwi.com Tequila** | "Seçili ortaklar". Self-serve olup olmadığı kaynaklarda çelişkili. | **Doğrulanmadı** | **Doğrulanmadı** | Kiwi'nin kendi "virtual interlining" ürünü | Kamuya açık 2026 bilgisi zayıf. |
| **Türk konsolidatörü** (Biletbank/AERTiCKET vb.) | B2B sözleşme, alt acenta modeli | **Doğrulanmadı** | **Doğrulanmadı** | Konsolidatör kendi akreditasyonuyla keser | Kamuya açık API dokümanı bulunamadı. |

### Değerlendirme notları (karar değil)

- **En düşük bariyer:** Duffel veya benzeri bir self-serve toplayıcı. Geliştirme için hızlı. Türkiye pazarına ve yerli taşıyıcılara uygunluğu teyit edilmeden ana sağlayıcı yapılmamalı.
- **Türkiye iç hatları:** THY (+AJet) ve Pegasus pazarın büyük kısmını oluşturuyor; bu gözlem kaynaklı değil, **doğrulanmadı**. Bu nedenle THY NDC'ye doğrudan veya aggregator üzerinden erişim kritik. GDS EDIFACT'in 30 USD ek ücreti marjı aşındırır.
- **GDS:** IATA veya host gerektirir, onboarding ayları bulabilir. MVP için ikinci faz adayı.

## Hold ve biletleme süreleri (durum makinesi için)

| Kaynak | Bulgu |
|---|---|
| Duffel | Hold order `payment_required_by` zamanına kadar ödenebilir; sonra yer bırakılır. `price_guarantee_expires_at` fiyat garantisidir ve reprice sonrası güncellenebilir ya da null olabilir. Ödemede tutar ve para birimi doğrulanır; eski tutar gönderilirse `price_changed` hatası, süre geçtiyse `past_payment_required_by_date` hatası döner. Hold/pay-later desteği 200+ havayoluna genişletildi (changelog). |
| GDS genel (Finnair, Amadeus, Qantas belgeleri) | TTL geçince biletlenmemiş segmentler iptal edilir. Fiyat garantisi süresi (TST geçerliliği) TTL'den bağımsızdır. NDC'de PGTTL ≤ TTL (Qantas). TTL ücret kuralından gelir ve en kısıtlayıcı olan geçerlidir. |
| Travelfusion | LCC'lerde anında biletleme (hold yok varsayılmalı; taşıyıcıya göre **doğrulanmadı**) |
| THY | Acenta rezervasyon kuralları sayfası var; somut TTL değeri bulunamadı (**doğrulanmadı**) |
| BSP iade | BSPlink iade başvurularını gönderimden itibaren 60 gün içinde otomatik işler (Res. 824r, 30.06.2021'den itibaren). Başvuru ömrü 24 ay. Void kuralları ve Türkiye remittance sıklığı **doğrulanmadı**. |

## Kaynaklar (erişim 18.12.2026)

- Amadeus self-service kapanışı: https://www.phocuswire.com/amadeus-shut-down-self-service-apis-portal-developers · https://airlabs.co/amadeus-self-service-api-shutdown · https://skift.com/2026/09/03/amadeus-brings-travel-tech-into-claude/
- THY TKCONNECT: https://www.turkishairlines.com/en-tr/tkconnect/why-tkconnect/ · https://www.turkishairlines.com/en-tr/tkconnect/resources/ · https://www.turkishairlines.com/en-tr/tkconnect/become-our-partner/ · https://www.turkishairlines.com/en-fr/flights/agency-information/booking-rules/
- Pegasus: https://devportal.flypgs.com · https://amadeus.com/en/newsroom/press-releases/pegasus-airlines-signs-ndc-distribution-agreement-amadeus · https://corporate.travelfusion.com/resources/supplier/pegasus · https://duffel.com/flights/airlines/pegasus · https://hitchhiker.net/news-en.html
- AJet / Atlas: https://www.traveldailynews.com/aviation/atlas-launches-ajets-latest-ndc-connection/
- Sabre: https://developer.sabre.com/guides/travel-agency/quickstart/quick-start-checklist · https://developer.sabre.com/guides/travel-agency/faqs
- Travelport: https://support.travelport.com/webhelp/JSONAPIs/Airv11/Content/Air11/General/GettingStartedGuide.htm · https://support.travelport.com/webhelp/uapi/Content/New_Customer_Path/NewCustomer_PreProd.htm
- Duffel: https://duffel.com/pricing · https://duffel.com/docs/guides/holding-orders-and-paying-later · https://duffel.com/docs/api/v2/payments · https://duffel.com/docs/guides/getting-an-accurate-price-before-booking · https://changelog.duffel.com/announcements/hold-order-pay-later-support-expanded-across-200-airlines
- Travelfusion: https://corporate.travelfusion.com/resources/xml-api · https://xmldocs.travelfusion.com · lisans ücreti (ikincil): https://cee-systems.gitbook.io/gol-and-tripgate-faq · https://www.travelfusion.com/corporate/about
- Kiwi Tequila: https://media.kiwi.com/articles-and-interviews/better-for-business-kiwi-com-takes-a-new-approach-to-partnerships/
- Konsolidatörler (ikincil): https://phptravels.com/tr/integrations/aerticket-api-integration · https://www.wboc.com/online_features/press_releases/traveldistro-launches-t-rkiyes-first-api-first-b2b-travel-marketplace-unifying-six-verticals/article_4ef46893-0232-5834-ba40-909c49a5671c.html
- TTL: https://easy.finnair.com/en/reservation---ticketing/ticketing/ticketing-time-limits · https://qantas.com/agencyconnect/au/en/policies/ticket/guides-and-information/qantas-ndc-booking-time-limits.html
- BSP iade: https://www.iata.org/en/fmc-documents/952feaa6-ad68-42c2-9013-3c34f2f651a6 · https://www.drv.de/public/Downloads_2021/21-04-19_Erweitertes_Refund_Application_Management_in_BSPlink.pdf

## Açık sorular

1. Duffel ve Travelfusion Türkiye'de kurulu bir tüzel kişiye canlı hizmet veriyor mu? TRY ile satış ve fatura nasıl işliyor? THY yurt içi NDC içeriği bu kanallarda var mı?
2. THY TKCONNECT API başvurusu için TÜRSAB belgesi veya IATA kodu şart mı? Ödemesiz order (hold) süresi ne kadar?
3. Pegasus ve AJet doğrudan bağlantı için asgari hacim ve teminat istiyor mu?
4. Türk konsolidatörleri hangi ödeme modelini sunuyor: cari hesap/bakiye mi, sanal kart mı? Komisyon ve servis bedeli yapısı nedir?
5. Uçuşlarda kendi servis bedelimizi eklemenin taşıyıcı ve konsolidatör sözleşmeleriyle uyumu.
