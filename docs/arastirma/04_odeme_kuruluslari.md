# 04 — Ödeme kuruluşları, 3DS, hosted checkout, tahsilat/mutabakat, chargeback

Hazırlanma: 18.12.2026 · Durum: araştırma notu. Hiçbir ödeme kuruluşuyla iletişime geçilmedi, hesap açılmadı.
Yöntem: Bulgular WebSearch sonuç özetlerinden alındı; WebFetch engelliydi. Bütün bağlantılara 18.12.2026'da erişildi.

## Kısa özet

- **Yasal çerçeve:** 6493 sayılı Ödeme ve Menkul Kıymet Mutabakat Sistemleri, Ödeme Hizmetleri ve Elektronik Para Kuruluşları Kanunu. Ödeme hizmetleri md.12, elektronik para ihracı md.18'de düzenleniyor (TCMB sayfası dipnotu). Yetkili ve güncel liste TCMB'nin "Ödeme Kuruluşları" ve "Elektronik Para Kuruluşları" sayfalarında.
- **2026'da izin durumu hareketli:**
  - Şubat 2026: Logo Ödeme ve Hangipara'ya izin verildi, Paratika'nın kapsamı genişletildi.
  - 18.02.2026 tarihli kararlarla Fzypay, Klon ve TTM'nin izinleri iptal edildi.
  - Ocak 2026'da 4 kuruluşun izni iptal edildi.
  - 2025 denetim sonuçları: 14 kuruluşun izni geçici olarak durduruldu.
  - Sonuç: Sözleşme öncesinde ve canlı dönemde düzenli aralıklarla TCMB listesinden lisans kontrolü yapılmalı.
  - Asgari özkaynak tebliği RG 31.01.2026/33154'te yayımlandı.
- **3D Secure:** Banka Kartları ve Kredi Kartları Hakkında Yönetmelik md.27/A/7, 21.11.2013 değişikliğiyle kart hamili doğrulamasının asgari 3-D Secure güvenlik önlemlerini karşılamasını öngörüyor; değişikliğin bir cümlesi 01.01.2016'da yürürlüğe girdi. 3DS'siz işlemde fraud sorumluluğu işyerindedir (Garanti BBVA belgesi). Bütün e-ticaret işlemleri için güncel bir BDDK zorunluluk metni bu oturumda **doğrulanmadı**.
- **Provizyon ve tahsilat (pre-auth/capture):**
  - Param, Sipay ve iyzico'nun kamuya açık dokümanlarında var.
  - Craftgate dokümanı: pre-auth **yalnız banka sanal POS'larında** kullanılabiliyor, **ödeme ve e-para kuruluşu POS'larında kullanılamıyor**. Ödeme kuruluşları üzerinden pre-auth desteğinin altta hangi banka veya kuruluşun işlediğine bağlı olabileceğine işaret ediyor. Sözleşmede ayrıca teyit edilmeli.
- **Chargeback:** iyzico el kitabına göre itiraz süresi itiraz nedenine bağlı, ancak işlem tarihinden itibaren 540 günü aşamaz. Bir rehbere göre seyahatte süre çoğu durumda hizmet tarihinden (uçuş tarihi, konaklama tarihi) itibaren 120 gün (ikincil). "Hizmet alınmadı" ayrı bir itiraz kategorisi.
- **Fon akışı riski:** Platform üçüncü taraf (otel, havayolu, ortak acenta) adına tahsilat yapıp aktarırsa, bu faaliyet 6493 kapsamında "ödeme hizmeti" sayılabilir. Ödeme kuruluşlarının pazaryeri ürünleri bu amaçla var: iyzico marketplace, Param pazaryeri, PayTR platform transfer. **Hukuki değerlendirme gerekir.**

## Karşılaştırma: teknik yetenekler (kamuya açık dokümana göre)

| Kuruluş                             | Hosted seçenek                                                                                    | Pre-auth                                                      | Capture (post-auth)                                                | Void / iptal                                                            | Kısmi iade                                                                                   | Not                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **iyzico**                          | Checkout Form (ödeme sayfası URL'si veya token). Hosted formda PRE_AUTH desteği **doğrulanmadı**. | Var (`/payment/preauth`; non-3DS akışı belgelenmiş)           | Var (PostAuth)                                                     | Aynı gün cancel; kart ekstresine yansımaz. **Kısmi tutar desteklemez.** | Var (tam/kısmi refund; v2 paymentId tabanlı)                                                 | Pre-auth geçerlilik süresi bulunamadı (**doğrulanmadı**).                                              |
| **PayTR**                           | iFrame API (sunucu `get-token` → iFrame)                                                          | Kamuya açık dokümanda bulunamadı (**doğrulanmadı**)           | —                                                                  | **Doğrulanmadı**                                                        | Refund API var; kısmi iade parametresi resmi metinde görülemedi (ikincil kaynak "var" diyor) | Platform transfer API'si var.                                                                          |
| **Param**                           | 3D/NS ödeme. Hosted sayfa **doğrulanmadı**.                                                       | Var (`TP_Islem_Odeme_OnProv`, `_WMD`, `_WKS`)                 | Var (`TP_Islem_Odeme_OnProv_Kapa`)                                 | Var (`TP_Islem_Iptal_OnProv`)                                           | **Doğrulanmadı**                                                                             | Pazaryeri API'si mevcut.                                                                               |
| **Sipay**                           | 3D akışı (`paySmart3D`). Hosted sayfa **doğrulanmadı**.                                           | Var (`transaction_type=PreAuth`, 3D ve non-secure)            | Confirm/Complete Payment                                           | Var (Confirm ile iptal)                                                 | Var (`amount` alanına iade tutarı)                                                           | Pre-auth "20 iş günü" (APP akışı) ya da "yaklaşık 20 gün" (non-secure) içinde tamamlanmalı; çelişkili. |
| **Craftgate** (ödeme orkestrasyonu) | Ortak ödeme sayfası bulunamadı (**doğrulanmadı**)                                                 | Yalnız **banka sanal POS'unda**; ödeme/e-para kuruluşunda yok | Var. Post-auth'ta ilk tutarın **1,5 katına kadar** tamamlanabilir. | **Doğrulanmadı**                                                        | **Doğrulanmadı**                                                                             | 3DS PRE_AUTH önce 3D Complete'ten geçmeli.                                                             |
| **Banka sanal POS** (ör. VakıfBank) | Banka 3D modeli                                                                                   | Ön provizyon var                                              | Ön provizyon kapama var                                            | Var                                                                     | Var                                                                                          | Banka dokümanı; doğrudan üye işyeri sözleşmesi gerekir.                                                |

Kart şeması kuralları ikincil kaynaklardan alındı; Türkiye'deki issuer'lar ve Troy için **doğrulanmadı**:

- Visa pre-auth yakalama penceresi 8 gün (Peach Payments).
- Mastercard pre-auth 30 günde düşer (Adyen).

## Seçenekler (iş modeli)

| Seçenek                                                   | Açıklama                                          | Artı                                                                           | Eksi / risk                                                                                                                                        |
| --------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Tek ödeme kuruluşu (iyzico / PayTR / Param / Sipay)    | Kendi adımıza üye işyeri                          | Hızlı ve basit. Hosted form ile PCI kapsamı küçülür (SAQ A, **doğrulanmadı**). | Pre-auth desteğinin hosted formda olup olmadığı kuruluşa göre değişiyor. Seyahat MCC'si için ek teminat veya bloke istenebilir (**doğrulanmadı**). |
| 2. Ödeme orkestrasyonu (Craftgate vb.) + birden fazla POS | Yönlendirme, yedek POS                            | Hata toleransı, maliyet optimizasyonu                                          | Pre-auth yalnız banka POS'unda. Ek maliyet.                                                                                                        |
| 3. Doğrudan banka sanal POS                               | Banka üye işyeri                                  | Ön provizyon ve kısmi iade olgun                                               | Onboarding ve teminat; hosted alan seçenekleri bankaya bağlı.                                                                                      |
| 4. Pazaryeri / alt üye işyeri modeli                      | Tedarikçi payı ödeme kuruluşu üzerinden aktarılır | 6493 riskini azaltabilir                                                       | Bed bank ve havayolu tarafının alt üye işyeri olması pratik olmayabilir (**doğrulanmadı**).                                                        |

## Kaynaklar (erişim 18.12.2026)

- TCMB listeleri: https://www.tcmb.gov.tr/wps/wcm/connect/TR/TCMB+TR/Main+Menu/Temel+Faaliyetler/Odeme+Hizmetleri/Odeme+Kuruluslari · https://www.tcmb.gov.tr/wps/wcm/connect/TR/TCMB+TR/Main+Menu/Temel+Faaliyetler/Odeme+Hizmetleri/Elektronik+Para+Kuruluslari
- 2026 izin ve iptal haberleri: https://www.cnbce.com/piyasalar/tcmbden-hangipara-logo-odeme-ve-paratika-karari-h25603 · https://www.cnbce.com/haberler/resmi-gazetede-yayimlandi-3-elektronik-para-kurulusunun-faaliyetleri-iptal-edildi-h25399 · https://www.haberturk.com/tcmb-2025te-7-odeme-ve-elektronik-para-kurulusunun-faaliyet-iznini-iptal-etti-3857304-ekonomi · https://www.alomaliye.com/2026/01/29/2025-yili-odeme-ve-elektronik-para-kuruluslarinin-gozetim-ve-denetim-sonuclari/amp/
- 3DS (BDDK yönetmelik değişikliği, RG 21.11.2013): https://www.resmigazete.gov.tr/eskiler/2013/11/20131121-2.htm
- iyzico: https://docs.iyzico.com/en/payment-methods/preauth-and-capture · https://docs.iyzico.com/en/payment-methods/preauth-and-capture/non-3ds/non-3ds-implementation/create-preauth-payment · https://docs.iyzico.com/en/payment-methods/preauth-and-capture/non-3ds/non-3ds-implementation/create-postauth-payment · https://docs.iyzico.com/en/advanced/refund-and-cancel · https://docs.iyzico.com/en/payment-methods/checkoutform/cf-implementation/cf-initialize
- PayTR: https://dev.paytr.com/en/iframe-api · https://dev.paytr.com/en/iade-api · https://dev.paytr.com/en/platform-transfer-talebi
- Param: https://dev.param.com.tr/en/api/on-provizyon · https://dev.param.com.tr/en/api/provizyon-kapatma-islemi · https://dev.param.com.tr/en/pazaryeri
- Sipay: https://apidocs.sipay.com.tr/3d-secure-preauthorization-payment-app-32019644e0 · https://apidocs.sipay.com.tr/tr/non-secure-%C3%B6n-provizyon-%C3%B6demesi-31343298e0 · https://apidocs.sipay.com.tr/tr/i%CC%87ade-26908125e0
- Craftgate: https://developer.craftgate.io/en/api/payment/pre-auth-post-auth-payment
- VakıfBank sanal POS: https://vbassets.vakifbank.com.tr/ticari/pos-uye-is-yeri-hizmetleri/vakifbank-sanal-pos-entegrasyon-dokumani-2.4-versiyon.pdf
- Chargeback: https://www.iyzico.com/assets/uploads/pdf/iyzico-ters-ibraz-chargeback-proseduru.pdf · https://media.iyzico.com/b/2018/01/Chargeback_handbook_standart.pdf · https://www.ideasoft.com.tr/chargeback/
- Kart şeması pre-auth süreleri (ikincil): https://support.peachpayments.com/support/solutions/articles/47001098670-how-long-is-a-pre-authorisation-pa-valid-for- · https://docs.adyen.com/issuing/payment-stages/authorisation-holds

## Açık sorular

1. Aday kuruluşların her birinde hosted checkout ile pre-auth birlikte çalışıyor mu? Pre-auth kaç gün geçerli? Capture tutarı provizyon tutarını aşabilir mi?
2. Seyahat sektörü (uçak bileti/MCC 4722 vb.) için kabul politikası, teminat veya bloke, hakediş süresi ve komisyon oranları (**hiçbiri kamuya açık bulunamadı**).
3. Fon akışı: tedarikçiye ödeme kendi hesabımızdan mı yapılacak, yoksa pazaryeri ürünüyle mi? Bu yapı 6493 açısından ödeme hizmeti sayılır mı?
4. Taksitli satış seyahatte mümkün mü, hangi sınırlarla? (Bu oturumda araştırılmadı.)
5. Chargeback'te kanıt paketi: PNR, e-bilet, voucher, check-in bilgisi. Tedarikçinin kanıt sağlama süresi ne olacak?
