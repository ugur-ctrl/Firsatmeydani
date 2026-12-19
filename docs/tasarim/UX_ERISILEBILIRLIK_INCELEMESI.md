# UX ve erişilebilirlik incelemesi (ilk tur)

Tarih: 19 Ara 2026. Kapsam: `main` @ 6a96106, `apps/mobile` (Expo, iOS/Android/web aynı kod).

Yöntem: `docs/ekran-goruntuleri/` altındaki 25 ekran görüntüsü (320 px ve masaüstü), bileşen ve ekran kodunun okunması
(`src/components`, `app/`), token kontrastlarının hesaplanması. Gerçek cihazda VoiceOver/TalkBack ile test ve klavyeyle
canlı gezinme bu turda **yapılmadı**. "Doğrulanmalı" diye işaretlenen bulgular koddan çıkarıldı ve cihazda teyit
edilmeli (kullanılabilirlik testi öncesi).

Önem derecesi:

- **Yüksek:** Bir kullanıcı grubu akışı tamamlayamaz ya da yanlış bir şeye inanarak ödeme yapabilir.
- **Orta:** Akış tamamlanır ama sürtünme, güven kaybı veya AA uyumsuzluğu var.
- **Düşük:** Cila, tutarlılık.

## Özet

| #     | Bulgu                                                                   | Önem   | WCAG 2.1                  | Durum                           | Görev |
| ----- | ----------------------------------------------------------------------- | ------ | ------------------------- | ------------------------------- | ----- |
| UX-01 | Rezervasyon durumu değişince ekran okuyucuya duyurulmuyor               | Yüksek | 4.1.3                     | Açık                            | FG-01 |
| UX-02 | Form hata özeti en altta, odak taşınmıyor, `alert` rolü yok             | Yüksek | 3.3.1, 2.4.3, 4.1.3       | Açık                            | FG-02 |
| UX-03 | Web sayfa dili büyük olasılıkla `en` (Türkçe metin İngilizce okunur)    | Yüksek | 3.1.1                     | Açık (doğrulanmalı)             | FG-03 |
| UX-04 | Fırsat kartında ham sağlayıcı kimliği, test rozeti koşulsuz             | Yüksek | — (güven kuralı)          | Açık (şema isteği)              | FG-04 |
| UX-05 | Fiyat onayında "Vazgeç"in sonucu belirsiz                               | Orta   | 3.3.4 (karşılanıyor)      | Metin düzeltildi, davranış açık | FG-13 |
| UX-06 | Provizyon aşamasında "Ödemeniz alındı" yanıltıcı                        | Orta   | —                         | **Kapandı** (katalog)           | —     |
| UX-07 | Sekme ikonları Unicode karakter; "Ara" ikonu çok küçük                  | Orta   | 1.4.11                    | Açık                            | FG-06 |
| UX-08 | 320 px arama ekranında form ve "Uçuş ara" ilk görünümün altında         | Orta   | —                         | Açık                            | FG-07 |
| UX-09 | "₺" simgesi ekran okuyucularda tutarsız; rehber "TL" diyor              | Orta   | 1.3.1 (dolaylı)           | Açık                            | FG-05 |
| UX-10 | Tarihte gün adı sonda; referans aralığında gereksiz gün adı             | Orta   | —                         | Açık                            | FG-10 |
| UX-11 | İskelet animasyonu "hareketi azalt" ayarını dikkate almıyor             | Orta   | 2.3.3 (AAA), görev kuralı | Açık                            | FG-11 |
| UX-12 | Web'de klavye odak göstergesi tanımlı değil                             | Orta   | 2.4.7                     | Açık (doğrulanmalı)             | FG-08 |
| UX-13 | Doğum tarihi: ipucu = yer tutucu tekrarı; `autoComplete="bday"` yok     | Orta   | 1.3.5                     | Açık                            | FG-14 |
| UX-14 | Durum ekranında iki ayrı bilgi notu ve uzun iç kimlik öne çıkıyor       | Düşük  | —                         | Kısmen (metin)                  | FG-15 |
| UX-15 | Fırsat kartında güzergâh başlığı iki kez yazıyor                        | Düşük  | —                         | Açık                            | FG-16 |
| UX-16 | "Aktarmasız" seçiliyken sonuç sayısı 17/17 kalıyor                      | Düşük  | —                         | Açık (doğrulanmalı)             | FG-17 |
| UX-17 | Sandbox sonuç açıklamaları düğmeye programatik olarak bağlı değil       | Düşük  | 1.3.1                     | Açık                            | FG-18 |
| UX-18 | Doğrulama zamanı satır başında yetim "·" ile başlıyor                   | Düşük  | —                         | **Kapandı** (katalog)           | —     |
| UX-19 | Hata özeti "kırmızı işaretli alanlar" diyor                             | Düşük  | 1.4.1                     | **Kapandı** (katalog)           | —     |
| UX-20 | "Bu fiyattan son N koltuk" aciliyet dili                                | Düşük  | — (karanlık desen)        | **Kapandı** (katalog)           | —     |
| UX-21 | "teyit" ve "doğrula" karışık; kullanıcıya "mock" ve "SANDBOX" görünüyor | Düşük  | 3.1.3 (AAA)               | **Kapandı** (katalog)           | —     |

Kabul ölçütüne göre durum: kritik akışlarda açık kalan AA bulguları UX-01, UX-02, UX-03, UX-12 ve UX-13. Hepsi
FG-01, 02, 03, 08 ve 14 ile frontend-mobil'e atandı. Bunlar kapanmadan kritik akışlar "AA uyumlu" sayılmamalı.

## Kritik akışlar

### A. Arama → seçim → yolcu bilgisi → fiyat değişimi → ödeme → durum

| Adım | Ekran                        | Görüntü                | Not                                                                                          |
| ---- | ---------------------------- | ---------------------- | -------------------------------------------------------------------------------------------- |
| 1    | Arama                        | 320-01, masaustu-01    | Varsayılan güzergâh dolu, hızlı tarih var. Form ekranın altında (UX-08).                     |
| 2    | Uçuş sonuçları + filtre      | 320-02, masaustu-02/03 | Toplam, kırılım, koşul ve sağlayıcı kartta. Kart uzun: 320 px'de bir ekrana ~1 kart sığıyor. |
| 3    | Teklif detayı                | 320-03, masaustu-04    | Kırılım tablosu net. "Fiyatı şimdi doğrula" iyi bir güven öğesi.                             |
| 4    | Yolcu/iletişim formu         | 320-04, masaustu-05    | Alan hataları metinli ve alanın altında (iyi). Özet ve odak sorunlu (UX-02).                 |
| 5    | Fiyat değişti (koşullu)      | 320-05, 320-06         | Eski/yeni yan yana, fark TL, onay düğmesinde tutar. Örnek bir desen.                         |
| 6    | Ödeme özeti                  | 320-07, masaustu-08    | Hosted ödeme açıklaması net; son ödeme zamanı var.                                           |
| 7    | Barındırılan ödeme (sandbox) | 320-08, masaustu-09    | Test sayfası açıkça etiketli.                                                                |
| 8    | Durum                        | 320-09, 320-10         | "Henüz kesin değil" ve "kesinleşti" ayrımı doğru uygulanmış.                                 |

Adım sayısı: fiyat değişmezse arama sonrası 6 ekran (sonuç, detay, form, ödeme özeti, ödeme sayfası, durum).
Sektör için makul. Ödeme özeti ekranı ayrı tutulmalı: hosted sayfaya geçmeden önce toplamı ve son ödeme zamanını
görmek güven sağlıyor.

Sürtünme noktaları:

1. **Form uzunluğu (adım 4).** Tek yetişkinde bile 320 px'de ~3 ekran boyu. Hata özeti en altta (UX-02). Kullanıcı
   "Fiyatı doğrula ve devam et"e bastığında yukarıdaki hatalı alanı görmüyor.
2. **Fiyat değişimi reddi (adım 5).** "Vazgeç" kullanıcıyı durum ekranına götürüyor ve rezervasyon `PRICE_CHANGED`
   olarak bekliyor. Kullanıcı rezervasyonu iptal ettiğini sanabilir (UX-05). Etiket "Şimdi onaylama" olarak
   değiştirildi. Durum ekranında ne kadar bekleyeceği de söylenmeli (FG-13).
3. **Provizyon ve kesinlik (adım 8).** Metin düzeltildi (UX-06). Ekran ayrıca "Ödeme sayfasından döndünüz" notunu ve
   durum notunu aynı görünümde art arda gösteriyor (UX-14).

Hata kurtarma: Ödeme reddinde "Ödemeyi tekrar dene" var. Fiyat teyidi süresi dolunca (`PRICE_REVALIDATION_REQUIRED`)
metin "rezervasyonu yeniden başlatın" diyor ama ekranda doğrudan bir eylem yok. FG-13 kapsamında teklif detayına
dönüş düğmesi önerildi.

### B. İptal / değişiklik talebi

Durum (kesin) → "İptal veya değişiklik talebi" (320-10) → form → "Talebiniz alındı". Toplam 3 adım. "Talep alınması
iptalin gerçekleştiği anlamına gelmez" cümlesi doğru ve korunmalı. Düğme yalnız `isConfirmed === true` iken görünüyor
(doğru). Tahmini iade tutarı talep **sonrası** gösteriliyor. Kullanıcı kararını tutarı görmeden veriyor. Tahmini
tutarın talep öncesinde gösterilmesi şema/backend değişikliği gerektirir (orkestratöre öneri, FG-20).

### C. Fırsat vitrini

320-11: Fırsat dili kurallara uygun (yüzde yok, üstü çizili fiyat yok, TL farkı, kaynak, gözlem sayısı ve tarih
aralığı var). Sorunlar: sağlayıcı adı yerine `mock-ucus-a` (UX-04), güzergâh iki kez yazıyor (UX-15) ve referans
açıklaması 320 px'de 7 satır. Uzun açıklama "Referans nasıl hesaplanır?" altında açılır bir bölüme alınabilir
(FG-16, düşük).

## Bulgu ayrıntıları

### UX-01 — Durum değişimi duyurulmuyor (Yüksek, 4.1.3 Durum mesajları)

`BookingHeadline` (`src/components/booking.tsx`) `Notice` içinde çiziliyor. `Notice` (`src/components/ui.tsx`)
`accessibilityLiveRegion` ya da `role` taşımıyor. Durum ekranı 2 saniyede bir yoklama yapıyor ve mesaj
"Sağlayıcı onayı bekleniyor"dan "Rezervasyonunuz kesinleşti"ye değişiyor. Ekran okuyucu kullanıcısı bunu duymuyor.
Yalnız sabit "Durum otomatik olarak güncelleniyor…" satırı `polite`. Ödeme gibi kritik bir anda bu büyük bir boşluk.
Görüntü: 320-09 → 320-10.

### UX-02 — Form hata özeti (Yüksek, 3.3.1, 2.4.3, 4.1.3)

`BookingForm.tsx` özeti gönder düğmesinin hemen üstünde, formun en altında gösteriyor. `role="alert"` yok, odak
taşınmıyor. Görme engelli kullanıcı düğmeye bastıktan sonra hiçbir şey olmamış gibi algılıyor. Gören kullanıcı da
320 px'de yukarıdaki hatalı alanları görmüyor. Alan hataları `role="alert"` taşıyor. Bu yüzden çok hata olduğunda
ekran okuyucu hepsini art arda okuyabilir. Özet tek duyuru olmalı. Görüntü: 320-04, masaustu-05.

### UX-03 — Web sayfa dili (Yüksek, doğrulanmalı, 3.1.1)

`app/+html.tsx` yok. Expo'nun varsayılan HTML şablonu `<html lang="en">` üretir. Bu durumda NVDA/VoiceOver Türkçe
metni İngilizce ses ve kurallarla okur ("Fırsatmeydanı" anlaşılmaz). Dışa aktarılmış `index.html`'de doğrulanmalı.

### UX-04 — Fırsat kartında sağlayıcı (Yüksek, güven)

`app/(sekmeler)/firsatlar.tsx` `providerLabel(s.providerId)` çağırıyor ve "Sağlayıcı: mock-ucus-a" gösteriyor. Test
rozetini de `mock` bayrağına bakmadan her kartta gösteriyor. `DealSummary` şemasında `providerName` ve `mock` alanları
yok. Şeffaflık kuralı (sağlayıcı bilgisi) bu ekranda karşılanmıyor. Gerçek sağlayıcılar geldiğinde test rozeti yanlış
yere düşer. Görüntü: 320-11 (alt kısım), masaustu-12.

### UX-05 — Fiyat değişimini reddetme (Orta)

3.3.4 (hata önleme: hukuki/finansal) karşılanıyor, çünkü yeni tutar açıkça onaylanmadan ödeme yapılamıyor. Ancak
"Vazgeç" etiketi rezervasyonun iptal edildiğini ima ediyordu. Katalogda "Şimdi onaylama" yapıldı. Durum ekranında
"Onayınızı bekliyor; dilerseniz başka bir teklif seçebilirsiniz" ve teklife/aramaya dönüş eylemi eksik (FG-13).
Görüntü: 320-05.

### UX-07 — Sekme ikonları (Orta, 1.4.11)

`app/(sekmeler)/_layout.tsx` ikon olarak ⌕ ◆ ♡ ● karakterlerini kullanıyor. "Ara" ikonu diğerlerinin yarısı boyutunda.
"Hesap" için dolu daire anlam taşımıyor. Glifler platforma göre farklı yazı tipinden çiziliyor. Etiket metni olduğu
için 1.1.1 ihlali yok. Ancak ikonların anlaşılırlığı ve tutarlılığı düşük. Görüntü: 320-01, 320-11, 320-12.

### UX-08 — 320 px arama ekranı (Orta, tek elle kullanım)

Üst çubukta "Fırsatmeydanı", altında ikinci bir marka bloğu, ardından 5 satırlık test bandı var. Formun ilk alanı
ekranın ortasına düşüyor. "Uçuş ara" düğmesi ilk görünümde değil. Başparmak bölgesinde (ekranın alt üçte biri) sekme
çubuğu var, birincil eylem yok. Görüntü: 320-01.

### UX-09 — Para birimi simgesi (Orta)

`formatMoney` "₺1.937,20" üretiyor. VoiceOver (tr) bunu "Türk lirası işareti bin dokuz yüz…" diye ya da simgeyi
atlayarak okuyabiliyor. Rehber (`METIN_REHBERI.md` §3) "1.937,20 TL" biçimini seçti.

### UX-10 — Tarih biçimi (Orta)

"26 Ara 2026 Cmt" gün adını sona koyuyor ve okunuşu kesiyor. Referans açıklamasında "19 Kas 2026 Per – 19 Ara 2026
Cmt" gün adları bilgi taşımıyor ve satırı uzatıyor (320-11). Rehber: gün adı yalnız uçuş/konaklama tarihinde ve
başta: "Cmt, 26 Ara 2026".

### UX-11 — Hareket azaltma (Orta)

`src/components/states.tsx` iskelet nabzı `Animated.loop` ile sürekli çalışıyor ve `isReduceMotionEnabled`
denetlenmiyor. Görev kuralı ("hareket azaltma") gereği düzeltilmeli.

### UX-12 — Web odak göstergesi (Orta, doğrulanmalı, 2.4.7)

Kodda `outline`, `focus` stili ya da `onFocus` yok. react-native-web'in `Pressable`'ı tarayıcı varsayılan çerçevesine
bırakıyor. Bazı stiller (`borderRadius`, `overflow`) çerçeveyi kırpabilir. Klavyeyle Tab gezinmesiyle denetlenmeli.
`colors.focus` token'ı tanımlı ama kullanılmıyor.

### UX-13 — Doğum tarihi alanı (Orta, 1.3.5)

İpucu ("GG.AA.YYYY") hem etiket altında hem yer tutucuda yazıyor (320-04). `autoComplete="bday"` (web:
`bday`, Android: `birthdate-full`) yok. Ad, soyad, e-posta ve telefon alanlarında `autoComplete` var (iyi).

### UX-14 … UX-17

- **UX-14:** "Ödeme sayfasından döndünüz…" ile durum mesajı iki ayrı mavi kutu (320-09). İç kimlik
  `bk_4e14cf686c2d4d199050a659` kartın ortasında. Metin "İşlem no" olarak düzeltildi, yerleşim FG-15'te.
- **UX-15:** Fırsat kartı "İstanbul → Antalya" başlığının altında "İstanbul → Antalya · 26 Ara…" tekrar ediyor (320-11).
- **UX-16:** masaustu-03'te "Aktarmasız" seçili, sayaç "17 sonuç" ve "17 / 17". Tüm mock uçuşlar aktarmasız olabilir.
  Filtre testleri geçiyor, veriyle doğrulanmalı.
- **UX-17:** Sandbox sayfasında her sonucun açıklaması düğmenin altında ayrı metin (320-08). Ekran okuyucu düğmeye
  odaklanınca açıklamayı duymuyor.

## Olumlu bulgular (korunmalı)

- Kesin rezervasyon dili yalnız `isConfirmed === true` iken gösteriliyor ve testle korunuyor.
- Fırsatta yüzde yok, üstü çizili fiyat yok, referansın kaynağı ve gözlem sayısı görünüyor.
- Fiyat değişimi ekranı: eski/yeni yan yana, fark TL ve yönüyle yazılı, onay düğmesinde tutar var.
- Bütün etkileşimli öğelerde `MIN_TOUCH = 44` uygulanmış. 320 px'de yatay taşma yok.
- Açık temada tüm metin/zemin çiftleri AA'yı geçiyor (bkz. `GORSEL_DIL.md` §3).
- Alan hataları metinli ve alanın altında. Yalnız renge dayanmıyor.
- Dinamik yazı boyutu açık (×2 sınırlı).
- Kart verisi uygulamaya hiç girilmiyor. Hosted ödeme açıklaması sade.
