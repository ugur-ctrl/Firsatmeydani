# Fırsatmeydanı — Hukuk, izinler ve tedarikçi araştırması: yönetici özeti ve karar listesi

Hazırlanma: 18.12.2026 · Hazırlayan: hukuk-arastirma agent · Kapsam: MIMARI_OZET.md'deki açık kararlar #1, #2, #3 ve #5.
**Bu belge hukuki tavsiye değildir.** Bütün bulgular hukuk danışmanıyla doğrulanacak araştırma notlarıdır. Hiçbir kurum veya sağlayıcıyla iletişime geçilmedi, form doldurulmadı, kayıt olunmadı.

> **Yöntem sınırlaması (önemli):** Bu oturumda WebFetch, alan adı izinleri nedeniyle çalışmadı (mevzuat.gov.tr ve alomaliye.com "ENOTFOUND" verdi). Bütün bulgular WebSearch sonuç özetlerinden derlendi; birincil sayfaların tam metni okunamadı. Bütün bağlantılara 18.12.2026'da erişildi. Mevzuatın güncel konsolide metni için mevzuat.gov.tr'nin oturum ağ ayarlarında izinli olması gerekir. "**Doğrulanmadı**" işareti olan her rakam ve süre sözleşme veya karar öncesinde teyit edilmeli.

Ayrıntılı dosyalar (hepsi bu klasörde):
- `01_acente_modeli.md`
- `02_ucus_envanteri.md`
- `03_otel_envanteri.md`
- `04_odeme_kuruluslari.md`
- `05_mevzuat.md`
- `06_cagri_merkezi_sla.md`

## 1. Yönetici özeti

1. **Satış yetkisi, bütün tedarikçi sözleşmelerinin önkoşulu.**
   - Seyahat acentaları Bakanlık işletme belgesiyle kurulur ve TÜRSAB'a üye olmak zorundadır (1618 SK md.2; Yönetmelik RG 05.10.2007/26664).
   - Bed bank'ler (Hotelbeds, WebBeds), GDS'ler ve THY TKCONNECT canlı erişimi ticari sözleşme ve onaya bağlıyor.
   - "Yalnız online uçak ve otel satışının acentalık sayılıp sayılmadığı" kamuya açık kaynaklarda net değil. Hukuk danışmanının ilk sorusu bu olmalı.
2. **Erişim ortamı 2026'da değişti.**
   - Amadeus Self-Service API'leri 17.07.2026'da kapandı; yalnız Enterprise kaldı.
   - THY, 01.05.2026'dan itibaren GDS EDIFACT bileti başına 30 USD ek ücret alıyor. NDC/API ve aggregator kanalları bu ücretten muaf.
   - Türkiye uçuş envanteri için NDC doğrudan bağlantı (THY TKCONNECT, Pegasus devportal, AJet via Atlas) veya toplayıcı (Duffel, Travelfusion) yolu, klasik GDS'e göre daha düşük maliyetli görünüyor. Ticari şartlar teyit edilmedi.
3. **Fırsat vitrini mevzuata doğrudan değiyor.**
   - Ticari Reklam Yönetmeliği'ndeki indirim öncesi fiyat kuralı 2022'de "son 30 günün en düşüğü" idi. 01.08.2026'dan itibaren mal satışında "son 10 günün en düşüğü" oldu (RG 01.07.2026/33297).
   - Bizim "30 günlük medyan referans" yaklaşımımız bu kuraldan farklı. Yüzde indirim etiketi kullanmadan önce hukuki görüş gerekli.
4. **Otel envanterinde belge filtresi gerekebilir.** 26.07.2024 değişikliği (RG 32613) acentaların belgesiz konaklama tesislerini satmasını engelliyor.
5. **Ödeme:**
   - Pre-auth/capture Param, Sipay, iyzico ve banka sanal POS'larında belgelenmiş.
   - Craftgate dokümanına göre pre-auth ödeme/e-para kuruluşu POS'larında kullanılamıyor, yalnız banka POS'unda kullanılabiliyor.
   - Hosted checkout ile pre-auth'un birlikte çalıştığı kamuya açık dokümanlarda net değil.
   - Lisans durumu hareketli: TCMB 2026'da birden çok kuruluşun iznini iptal etti. Lisans kontrolü sürekli yapılmalı.
6. **Paket (faz 2):** Uçak+otel birlikte satış Paket Tur Sözleşmeleri Yönetmeliği'ne girebilir. Hizmetlerin ayrı faturalanması kapsamı değiştirmeyebilir.
7. **KVKK:** GDS'ler, bed bank'ler ve bulut sağlayıcıları büyük olasılıkla yurt dışında. 2024 rejimi (md.9, Yönetmelik RG 10.07.2024) standart sözleşme ve Kurula bildirim gerektirebilir. Başlangıçta VERBİS istisnası olası: <50 çalışan ve <100 milyon TL bilanço (Kurul Kararı 2025/1572).
8. **Çağrı merkezi:** Seyahat veya e-ticaret için sektöre özgü bir cevaplama SLA'sı bulunamadı. BTK ve BDDK ölçütleri (%80/20 sn; %80 hizmet seviyesi, %95 karşılanma) kıyas olarak kullanılabilir. Yasal iade süreleri 14 gün (cayma), 7 gün (SHY-Yolcu, havayolu) ve 60 gün (BSP) iç SLA'nın alt sınırını belirliyor.

## 2. Uğur'un vermesi gereken kararlar (öncelik sırasıyla)

| # | Karar | Seçenekler | Değerlendirme | Bloke ettiği iş | Süre / maliyet (kaynaklı) |
|---|---|---|---|---|---|
| **K1** | **Hukuki satıcı modeli** (MIMARI_OZET #1) | A) Kendi TÜRSAB belgesi + konsolidatör/toplayıcı. B) A + IATA (GoLite/GoStandard). C) Lisanslı acentayla ortaklık (ortak acenta satıcı). D) Affiliate. | A en çok kontrol sağlar ama belge süreci ve maliyeti var. C en hızlı olabilir ama platformun hukuki niteliği, KVKK rolleri ve fon akışı belirsiz. D işlem platformu hedefiyle çelişir. B MVP için erken görünüyor. | Canlı satış; ödeme kuruluşu başvurusu (satıcı kim?); bütün tedarikçi sözleşmeleri | TÜRSAB giriş ödentisi 649.278,99 TL, belge bedeli 44.000 TL, aidat 32.463,96 TL (2026; danışmanlık sitesi, **doğrulanmadı**). Teminat: resmi sayfada 7.000/6.000/5.000 TL (eski görünüyor, **doğrulanmadı**). IATA GoStandard asgari teminat TRY 1.250.000 (Türkiye'ye ait olduğu **doğrulanmadı**). Belge süresi: **doğrulanmadı**. |
| **K2** | **Hukuk danışmanı ile ilk görüşmenin kapsamı** | Sadece K1 ya da K1 + reklam/fırsat + KVKK + paket tur | 05'teki 6 soru ve 01'deki 6 soru tek bir brifte toplanabilir. | K1, K5, K6 | **Doğrulanmadı** |
| **K3** | **İlk uçuş sağlayıcı(lar)ı** (MIMARI_OZET #2) | a) Toplayıcı (Duffel/Travelfusion). b) THY TKCONNECT NDC + Pegasus devportal (+ AJet/Atlas). c) Türk konsolidatörü. d) GDS (Amadeus Enterprise / Sabre / Travelport). | (a) geliştirme için hızlı, ama Türk tüzel kişi ve yerli taşıyıcı kapsamı teyitsiz. (b) Türkiye pazarına uygun, ama büyük olasılıkla acenta kimliği ister. (d) EDIFACT'te THY +30 USD/bilet ve onboarding "aylar" (Sabre). | Gerçek uçuş adapter'ı; hold/TTL dalları | Duffel ~3 USD/sipariş + koşullara bağlı ek ücretler (ikincil, **doğrulanmadı**). Travelfusion ~2.000 EUR/yıl veya ~5 USD/rezervasyon (ikincil, **doğrulanmadı**). THY EDIFACT +30 USD/bilet (THY sayfası). |
| **K4** | **Ödeme kuruluşu ve fon akışı** (MIMARI_OZET #3) | 1) Tek ödeme kuruluşu. 2) Orkestrasyon (Craftgate) + banka POS. 3) Doğrudan banka sanal POS. 4) Pazaryeri / alt üye işyeri. | Pre-auth gereksinimi banka POS'unu veya pre-auth'u hosted formda destekleyen bir kuruluşu öne çıkarıyor. Üçüncü taraf adına tahsilat 6493 riskini doğurabilir (hukuki görüş). | Gerçek ödeme adapter'ı; durum makinesi dalı (pre-auth var/yok) | Komisyon, teminat ve hakediş: kamuya açık veri yok (**doğrulanmadı**) |
| **K5** | **Fırsat vitrini dili ve referans fiyat yöntemi** | i) Yüzde indirim etiketi + piyasa referansı. ii) Yalnız "fiyat geçmişi" grafiği, indirim iddiası yok. iii) Yalnız kendi satış fiyatımıza göre indirim (10/30 gün kuralı). | (i) aldatıcı reklam riski taşıyabilir. (ii) ve (iii) daha muhafazakâr. Hizmetlere uygulanış hukuk danışmanından teyit edilmeli. | Aşama 2–3 DealScoring metinleri ve UI etiketleri | — |
| **K6** | **İlk otel sağlayıcı(lar)ı ve fiyat modeli** | Global bed bank (Hotelbeds/WebBeds/RateHawk) + yerel (Paximum/TravelDistro); net mi komisyonlu mu | Net model fatura ve konaklama vergisi yükünü bize getirir. Belgesiz tesis filtresi tedarikçiyle teyit edilmeli. | Otel adapter'ı; kanonik katalogda belge alanı | **Doğrulanmadı** |
| **K7** | **Barındırma bölgesi ve KVKK yurt dışı aktarım kurgusu** (MIMARI_OZET #4) | TR içi / AB bulut; standart sözleşme veya arızi aktarım | Tedarikçilerin çoğu yurt dışında olduğundan aktarım barındırmadan bağımsız olarak doğacak. | Aşama 5 runbook; tedarikçi sözleşmeleri | Standart sözleşme bildirimi 5 iş günü (ikincil, **doğrulanmadı**) |
| **K8** | **Çağrı merkezi modeli ve dış SLA taahhüdü** (MIMARI_OZET #5) | İç ekip / dış kaynak / hibrit self-servis | Yasal iade süreleri alt sınır. Telefon için BTK/BDDK ölçütleri kıyas olarak kullanılabilir. | Backoffice kuyrukları, bildirim kuralları | **Doğrulanmadı** |
| **K9** | **e-Belge entegratörü ve fatura kurgusu** | Özel entegratör seçimi; servis bedeli / komisyon / net-marj faturası | e-Arşiv eşikleri kaynaklarda çelişkili; mali müşavir ve GİB teyidi gerekli. | Canlı satış öncesi | **Doğrulanmadı** |
| **K10** | **Faz 2 paket satışı** | Paket tur olarak tasarla / ayrı satışlar olarak tut | Ayrı faturalansa da paket sayılabilir; organizatör sorumluluğu doğar. | Faz 2 kapsamı | — |

Önerilen sıra mantığı: K1 ve K2 bütün diğer kararları bloke ediyor. K3, K4 ve K5 Aşama 2–4 tasarımını etkiliyor. K6–K10 canlıya geçiş öncesine kadar bekleyebilir.

## 3. Teknik ekip için: rezervasyon durum makinesini etkileyen kamuya açık bilgiler

Kaynak bağlantıları 02 ve 04 dosyalarında. Hepsi kamuya açık dokümanlardan; sözleşme dönemi sürümleri farklı olabilir.

### 3.1 Ödeme kuruluşlarının yetenekleri

| Kuruluş | Hosted checkout / fields | Pre-auth | Capture | Void (iptal) | Kısmi iade | Durum makinesine etkisi |
|---|---|---|---|---|---|---|
| iyzico | Checkout Form (URL/token). Pre-auth ile birlikte kullanımı **doğrulanmadı**. | Var (non-3DS belgelenmiş) | PostAuth | Aynı gün, **yalnız tam tutar** | Var (refund v1/v2) | Kısmi geri alma her zaman REFUND dalına gider. Pre-auth hosted formda yoksa "tahsilat sonra telafi" dalı gerekir. |
| PayTR | iFrame API | Kamuya açık dokümanda yok (**doğrulanmadı**) | — | **Doğrulanmadı** | Refund API (kısmi **doğrulanmadı**) | Varsayılan dal: tahsilat → başarısızlıkta iade. |
| Param | 3D/NS (hosted **doğrulanmadı**) | `TP_Islem_Odeme_OnProv` | `..._OnProv_Kapa` | `TP_Islem_Iptal_OnProv` | **Doğrulanmadı** | Tam pre-auth/capture/void dalı mümkün. |
| Sipay | 3D akışı | `PreAuth` | Confirm/Complete | Var | Var (`amount`) | Pre-auth 20 (iş) gün içinde tamamlanmalı; sonra düşer. Süre aşımı işi gerekir. |
| Craftgate | **Doğrulanmadı** | Yalnız banka POS'unda | Var; ilk tutarın **1,5 katına** kadar | **Doğrulanmadı** | **Doğrulanmadı** | Fiyat artışında yeniden pre-auth gerekmeyebilir. Bu bir **iş kuralı** ve müşteri onayı gerektirir (hukuki teyit gerekir). |
| Banka sanal POS (ör. VakıfBank) | Banka 3D modeli | Ön provizyon | Kapama | Var | Var | Olgun dal; onboarding ağır. |

Kart şeması pre-auth süreleri (ikincil): Visa ~8 gün, Mastercard 30 gün. Türkiye ve Troy için **doğrulanmadı**.

Önerilen soyutlama (öneri değil, tasarım girdisi): `PaymentCapabilities { preAuth, preAuthViaHosted, captureMaxRatio, voidSameDayOnly, voidPartial, refundPartial, preAuthTtl }`. Adapter bu bayrakları döner. Orkestratör `PAYMENT_AUTHORIZED` ya da `PAYMENT_CAPTURED_FIRST` (telafi gerektiren) dalını seçer.

### 3.2 Uçuş sağlayıcılarında hold ve biletleme

| Sağlayıcı / kanal | Hold | Süre alanı | Fiyat garantisi | Not |
|---|---|---|---|---|
| Duffel | Var (hold order; 200+ havayoluna genişledi) | `payment_required_by` sonrası yer bırakılır | `price_guarantee_expires_at` null ise fiyat ödemeye kadar değişebilir | Ödemede güncel tutar zorunlu; aksi halde `price_changed`. Süre geçince `past_payment_required_by_date`. |
| GDS (Amadeus/Sabre/Travelport) | PNR + TTL | OPW (uyarı) / OPC (iptal); diğer GDS'lerde SSR ADTK | TST geçerliliği TTL'den bağımsız; NDC'de PGTTL ≤ TTL | TTL ücret kuralından gelir, en kısıtlayıcı geçerlidir. |
| THY NDC | **Doğrulanmadı** | **Doğrulanmadı** | **Doğrulanmadı** | Ödemesiz order şartları sözleşmede sorulmalı. |
| Travelfusion (LCC) | Genelde yok; anında biletleme | — | — | `hold` → `unsupported`; reprice → pay → book tek adımda. |
| BSP iade | — | Otomatik işleme ≤60 gün | — | REFUND_PENDING durumunun uzun yaşaması gerekir. |

### 3.3 Otel

| Sağlayıcı | Akış | Hold |
|---|---|---|
| Hotelbeds | Availability → (rateType = RECHECK ise) CheckRate → Booking. BOOKABLE ise doğrudan. | Kamuya açık hold bulunamadı. Pre-auth sonrası doğrudan book, başarısızlıkta void. |
| Expedia Rapid | Expedia Collect / Property Collect. Property Collect'te SCA durumunda Rapid MoR. | **Doğrulanmadı** |

### 3.4 Durum makinesi çıkarımları

1. Hold desteği bir sağlayıcı özelliği değil, **teklif bazında** bir özellik. Duffel'da bile havayoluna göre değişiyor. Adapter, `hold` yeteneğini teklif düzeyinde döndürmeli.
2. **Yer tutma süresi ile fiyat garantisi süresi ayrı alanlar.** Ödeme adımı öncesinde fiyat garantisi bitmişse REPRICING'e dönülmeli.
3. **Pre-auth yoksa** (PayTR varsayımı veya ödeme kuruluşu POS'unda Craftgate): AWAITING_PAYMENT → CAPTURED → BOOKING_PENDING → (başarısız) REFUND_PENDING dalı zorunlu. Aynı gün tam void, sonraki gün refund.
4. **Pre-auth süre aşımı** (Sipay 20 (iş) gün; şema kuralları): BOOKING_PENDING için zaman aşımı işi ve otomatik void gerekir.
5. **Capture tutarı provizyondan farklı olabilir** (Craftgate ≤1,5x). Fiyat artışını sessizce tahsil etmek tüketici mevzuatı riski taşır. Müşteri onayı akışı gerekir.
6. **Chargeback** 540 güne kadar gelebilir. Rezervasyon kaydı ve kanıtlar (PNR, e-bilet, voucher) en az bu süre saklanmalı. KVKK saklama süresiyle uyumlaştırılmalı.

## 4. Doğrulanamayan başlıca noktalar

- 1618 kapsamında online satışın acentalık sayılıp sayılmadığı; Yönetmelik md.6 metni.
- Güncel teminat, TÜRSAB ödentisi/aidatı ve belge süresi; 7565 SK geçici maddesinin içeriği.
- IATA Türkiye asgari teminatı (TRY 1.250.000) ve GoLite'ın Türkiye'deki durumu.
- Duffel, Travelfusion ve Kiwi'nin Türk tüzel kişiye hizmeti, fiyatları ve THY/Pegasus/AJet kapsamı.
- THY NDC hold süresi; Türk konsolidatörlerinin API ve ticari şartları.
- Bed bank'lerin ticari şartları, belge filtresi ve hold desteği.
- Hosted checkout ile pre-auth birlikteliği (iyzico, PayTR); pre-auth geçerlilik süreleri; seyahat MCC kabul ve teminat şartları.
- Mesafeli Sözleşmeler Yönetmeliği md.15 otel istisnası ve 2022 değişikliklerinin yürürlük tarihleri.
- 10 günlük indirim kuralının hizmetlere uygulanışı.
- e-Arşiv eşikleri; CK 12059 (konaklama vergisi %1 uzatımı).
- KVKK standart sözleşme bildirim süresi (5 iş günü).
- Seyahat ve e-ticaret için çağrı merkezi SLA düzenlemesinin varlığı.
