# Fırsatmeydanı.com — Ürün ve iş modeli v1.0
Tarih: 18 Aralık 2026. Durum: konsept ve teknik tasarım; entegrasyon anlaşmaları doğrulanmadı.

## Amaç
Türkiye odaklı, uçak bileti ve otel rezervasyonunu tek sitede sunan, fiyat avantajını açıklanabilir biçimde gösteren işlem platformu. Kullanıcı sitede arar, seçer, öder ve rezervasyon durumunu izler. İlk faz uçak + otel; ikinci faz uçak+otel paketleri ve transfer.

## Referans incelemesi
- ENUYGUN: uçak/otel/otobüs/araç/transfer, uçak+otel, PNR ve iptal/iade self-servis; uçuşta servis komisyonu, otelde tedarikçi komisyonu. https://www.enuygun.com/ ve https://www.enuygun.com/hakkinda/
- Ucuzabilet: uçak, otel, otobüs, araç, transfer; check-in, değişiklik ve iptal araçları; acente üzerinden satış. https://www.ucuzabilet.com/ ve https://www.ucuzabilet.com/rezervasyon/odeme
- ETS: otel, tur, uçak, villa; otel+uçak akışında otel/oda, uçuş ve transfer seçimi. https://www.etstur.com/rehber/otel-ucak-satin-alma-nasil-yapilir
- Jolly: otel/uçak/transfer kombinasyonlarından en az ikisini seçerek paket arama. https://www.jollytur.com/paketle-kazan
Bu sitelerin kamuya açık kullanıcı akışları incelenmiştir; dahili sistemleri, API yetkileri ve B2B fiyat anlaşmaları doğrulanmamıştır.

## Ürün stratejisi
Farklılaştırıcı unsur yalnızca en düşük fiyat değil: gerçek müsaitlik, toplam maliyet şeffaflığı, fiyat geçmişi kanıtı, iptal koşulları ve güvenilir işlem. Rakip sitelerin verilerini izinsiz kopyalamak yerine lisanslı tedarikçi API'leri / yetkili konsolidatör / acente iş ortağı kullanılacak. Rakipler otomatik olarak tedarikçi değildir.

## Roller
Misafir; kayıtlı müşteri; müşteri destek; operasyon; finans; yönetici; tedarikçi entegrasyon servisi.

## MVP fonksiyonları
1. Uçuş arama: tek yön/gidiş dönüş, havalimanı, tarih, yetişkin/çocuk/bebek, kabin; filtreler aktarma, bagaj, saat, fiyat.
2. Otel arama: destinasyon, tarih, oda/konuk, fiyat, yıldız, pansiyon, iptal koşulu; oda bazında müsaitlik.
3. Teklif detayları: sağlayıcı, toplam vergi/servis bedeli, son doğrulama zamanı, kurallar.
4. Rezervasyon: yolcu/konuk bilgileri, doğrulama, fiyat yeniden sorgulama, ödeme, sağlayıcıdan kesin onay, PNR/voucher.
5. Hesap: rezervasyon geçmişi, bildirimler, iptal/değişiklik talebi.
6. Yönetim: sağlayıcı durumu, siparişler, mutabakat, iade kuyruğu, kampanya, içerik, audit log.
7. Fırsat vitrini: doğrulanmış indirim, referans fiyatın kaynağı ve tarihi; doğrulanamayan fırsata yüzde indirim etiketi koyma.

## Ticari model
Uçuş servis bedeli veya sözleşmeli komisyon; otel net fiyat üzerine sözleşmeli marj veya tedarikçi komisyonu. Vergi, iadeler, ödeme komisyonları, chargeback ve müşteri hizmetleri giderleri ayrı hesaplanır. Satış ortaklığı olmadan ve satış/acentelik yetkisi olmadan üçüncü taraf envanterin otomatik satışı varsayılmaz.

## Uyum kapıları
TÜRSAB/seyahat acenteliği ve biletleme yetkisi (gerekirse IATA veya yetkili konsolidatör), mesafeli sözleşme ve turizm mevzuatı, KVKK, ETBİS uygulanabilirliği, PCI DSS kapsamının minimize edilmesi, 3DS, fatura/e-belge, tüketici iptal/iade süreçleri hukuk danışmanıyla doğrulanacak. Lisanslı ödeme kuruluşuyla tahsilat modeli ve fon akışı sözleşmeyle belirlenecek.

## MVP kabul ölçütleri
Uçuş ve otel arama çalışır; hiçbir fiyat canlı teyit edilmeden tahsil edilmez; ödeme ile sağlayıcı onayı tutarlı yürütülür; başarısız rezervasyonda otomatik telafi/iade kuyruğu oluşur; kullanıcıya kesin rezervasyon yalnız sağlayıcı onayıyla bildirilir; her işlem izlenebilir.
