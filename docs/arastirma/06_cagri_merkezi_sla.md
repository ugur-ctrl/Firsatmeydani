# 06 — Çağrı merkezi ve iptal/iade SLA beklentileri

Hazırlanma: 18.12.2026 · Durum: araştırma notu. Hukuki tavsiye değildir. Bütün bağlantılara 18.12.2026'da erişildi. Bulgular WebSearch özetlerinden alındı.

## Kısa özet

- **Genel kural bulunamadı:** Seyahat acentaları veya e-ticaret hizmet sağlayıcıları için Ticaret Bakanlığı'nın çağrı merkezine **özgü** bir hizmet seviyesi (cevaplama süresi vb.) düzenlemesi bu araştırmada bulunamadı (**doğrulanmadı**; yokluğu da kesin değil).
- **Sektörel kıyas için iki örnek var.** Bunlar bizi bağlamaz, yalnız piyasa beklentisi için referanstır:
  - BTK (elektronik haberleşme ve posta): gerçek kişiye bağlanma seçeneği en fazla 20 saniye içinde sunulmalı; aramaların en az %80'i 20 saniye içinde cevaplanmalı; şikayet çözüm süreleri ayrıca izleniyor.
  - BDDK (bankalar, RG 20.05.2020): hizmet seviyesi aylık en az %80, karşılanma oranı aylık en az %95, yıllık ulaşılabilirlik en az %95. Ana menüye uğramadan doğrudan temsilciye bağlanma seçeneği zorunlu; 60 yaş ve üstü kullanıcılar için de geçerli.
- **Yasal süreler** (dış SLA'nın alt sınırını belirler):
  - Cayma uygulanabilen durumlarda bildirimden itibaren 14 gün içinde iade (Mesafeli Sözleşmeler Yönetmeliği; ikincil).
  - Havayolu uçuşu iptal ettiğinde 7 gün içinde iade (SHY-Yolcu; ikincil; havayolunun yükümlülüğü).
  - BSP'de iade başvurusu 60 gün içinde otomatik işlenir.
  - Chargeback en fazla 540 gün; seyahatte genellikle hizmet tarihinden itibaren 120 gün.
  - Tüketici hakem heyeti sınırı 186.000 TL (2026).
- **E-ticaret yönetmeliği:** Hizmet sağlayıcının ana sayfada "iletişim" başlığı altında bilgi bulundurması gerekiyor (2022 Yönetmelik md.5). Şikayete yanıt süresi belirleyen bir madde bulunamadı.

## Seçenekler

| Seçenek                                                 | Açıklama                                               | Artı                       | Eksi                                                  | Maliyet          |
| ------------------------------------------------------- | ------------------------------------------------------ | -------------------------- | ----------------------------------------------------- | ---------------- |
| 1. İç ekip, mesai içi + 7/24 acil hat (uçuş günü)       | Küçük ekip; uçuş günü sorunları için nöbet             | Kalite ve bilgi kontrolü   | Ölçek sınırı                                          | **Doğrulanmadı** |
| 2. Dış kaynak çağrı merkezi                             | Türk çağrı merkezi firması                             | Hızlı ölçek; 7/24          | Seyahat bilgisi eğitimi; KVKK veri işleyen sözleşmesi | **Doğrulanmadı** |
| 3. Hibrit: self-servis + chat/e-posta + sınırlı telefon | Rezervasyon yönetimi, iptal talebi formu, durum takibi | Maliyet düşük; izlenebilir | Telefon beklentisi olan müşteri segmenti              | **Doğrulanmadı** |

## Değerlendirme için taslak iç SLA tablosu (yasal zorunluluk değil, tartışma girdisi)

| Olay                                  | Taslak hedef                                                                             | Dayanak / gerekçe                            |
| ------------------------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------- |
| Ödeme alındı, sağlayıcı onayı gelmedi | Otomatik telafi: provizyon iptali veya iade, dakikalar içinde; müşteriye anında bildirim | 01 doküman kabul ölçütü; pre-auth varsa void |
| Müşteri iptal talebi (iadeli tarife)  | Talebin alındığı bildirimi anında; tedarikçiye iletim aynı gün                           | İç hedef                                     |
| Tedarikçiden iade onayı → karta iade  | ≤14 gün (cayma kapsamında yasal); diğer durumlarda iç hedef                              | Mesafeli Sözleşmeler Yönetmeliği (ikincil)   |
| Havayolu kaynaklı iptal               | Havayolunun 7 günlük yükümlülüğüne uyum; acentanın aktarımı için hedef belirlenmeli      | SHY-Yolcu (ikincil)                          |
| BSP üzerinden iade (IATA modelinde)   | BSP 60 gün otomatik işleme; müşteriye beklenen süre şeffaf gösterilmeli                  | IATA Res. 824r                               |
| Telefon cevaplama (kıyas)             | %80 / 20 sn (BTK) ya da %80 hizmet seviyesi (BDDK)                                       | Kıyas; bağlayıcı değil                       |
| Chargeback kanıt yanıtı               | Ödeme kuruluşu süresine bağlı (**doğrulanmadı**)                                         | 04                                           |

KVKK notları:

- Çağrı kaydı için aydınlatma metni gerekir.
- Dış kaynak çağrı merkezi veri işleyen olarak konumlanır.
- Yurt dışından hizmet alınırsa md.9 kapsamında yurt dışı aktarım değerlendirmesi gerekir (bkz. 05).

## Kaynaklar (erişim 18.12.2026)

- BTK hizmet kalitesi tebliği (2012): https://www.alomaliye.com/2012/08/17/elektronik-haberlesme-sektorunde-hizmet-kalitesi-yonetmeligi-ek-4un-uygulamasina-iliskin-teblig · 2014 değişikliği: https://www.alomaliye.com/2014/01/21/elektronik-haberlesme-sektorunde-hizmet-kalitesi-yonetmeligi-ek-4un-uygulamasina-iliskin-tebligde-degisiklik-yapilmasina-dair-teblig
- BTK posta çağrı merkezi ölçütleri (2018): https://www.btk.gov.tr/uploads/boarddecisions/posta-hizmet-saglayicilarinin-cagri-merkezlerine-iliskin-hizmet-kalitesi-olcutleri/206-06-posta-hizmet-saglayicilarinin-cagri-merkezlerine-iliskin-hizmet-kalitesi-olcutleri-03-07-2018.pdf
- BDDK banka çağrı merkezleri (RG 20.05.2020): https://www.resmigazete.gov.tr/eskiler/2020/05/20200520-9.htm · https://assets.kpmg.com/content/dam/kpmg/tr/pdf/2020/06/banka-cagri-merkezlerinde-yeni-donem.pdf
- E-ticaret yönetmeliği md.5: https://www.resmigazete.gov.tr/eskiler/2022/12/20221229-5.htm
- İade süreleri: 05 ve 02 dosyalarındaki kaynaklar; BSP: https://www.iata.org/en/fmc-documents/952feaa6-ad68-42c2-9013-3c34f2f651a6

## Açık sorular

1. Seyahat acentaları için Ticaret Bakanlığı veya KTB'nin çağrı merkezi ya da şikayet yanıt süresi düzenlemesi var mı? (Bu araştırmada bulunamadı.)
2. Tedarikçi sözleşmelerinde iade süreleri: bed bank'ler ne kadar sürede iade ediyor, konsolidatörler ne kadar sürede?
3. Uçuş günü (check-in, rötar, iptal) için 7/24 destek gerekli mi? Hangi kanallardan?
4. Müşteriye iade süresi taahhüdü (ör. "X iş günü") tedarikçi sürelerinden bağımsız verilebilir mi? Verilirse ön ödemeli iade likiditesi nasıl sağlanacak?
