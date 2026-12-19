# Türkçe arayüz metin rehberi

Kapsam: uygulamada, web'de ve bildirim e-postalarında kullanıcının gördüğü her metin. Metinlerin tek kaynağı
`apps/mobile/src/i18n/tr.ts`. Bileşenlere metin gömülmez. Yeni metin önce kataloğa eklenir ve bu rehbere uymalıdır.

## 1. Ses tonu

**Sade, saygılı, abartısız.** Kullanıcı para harcıyor ve bize güvenmek zorunda. Metin, bu güveni sözle değil açıklıkla
kazanır.

| İlke                                 | Yap                                                                          | Yapma                                    |
| ------------------------------------ | ---------------------------------------------------------------------------- | ---------------------------------------- |
| Önce olgu, sonra öneri               | "Bu teklif için yer kalmadı. Başka bir seçenek seçin."                       | "Eyvah! Geç kaldınız 😔"                 |
| Ne olduğunu ve ne yapılacağını söyle | "Ödeme tamamlanamadı. Kartınızdan tutar çekilmedi; tekrar deneyebilirsiniz." | "Hata oluştu."                           |
| Kesinliği abartma                    | "Sağlayıcı onayı bekleniyor; rezervasyon henüz kesin değil."                 | "Rezervasyonunuz tamam!" (onay gelmeden) |
| Satış baskısı kurma                  | "Sağlayıcının bildirdiği müsait koltuk: 3"                                   | "Son 3 koltuk, kaçırmayın!"              |
| Suçlama                              | "Geçerli bir e-posta adresi girin."                                          | "E-postanızı yanlış girdiniz."           |
| Kısa ama eksiksiz                    | Bir cümlede bir fikir; en fazla iki cümle                                    | Paragraf boyu uyarı                      |

Yasaklı dil (karanlık desen): "kaçırma", "son şans", "acele et", "herkes bunu alıyor", sahte geri sayım, sahte stok
uyarısı, varsayılan olarak işaretli pazarlama onayı, "Hayır, tasarruf etmek istemiyorum" türü utandırıcı ret
düğmeleri. Ünlem işareti ve emoji kullanılmaz.

## 2. Hitap

- Kullanıcıya **"siz"** diye hitap edilir. Fiiller "-ın/-in" emir kipiyle yazılır: "seçin", "girin", "kontrol edin".
  "Lütfen" yalnız bir şey talep edilirken ve kullanıcı bir aksilik yaşamışken kullanılır; her cümleye eklenmez.
- Kurum kendinden **"biz"** diye söz eder: "bildireceğiz", "ekibimiz inceliyor". Marka adı cümle içinde kesme işaretiyle
  çekimlenir: "Fırsatmeydanı'nın".
- Düğmeler eylemi anlatır ve mastar değil emir kipiyle yazılır: "Uçuş ara", "Ödemeye geç", "Fiyatı şimdi doğrula".
  Onay düğmesi sonucu ve tutarı içerir: "Yeni fiyatı onaylıyorum: 2.054,00 TL".
- Kullanıcının ağzından yazılan seçenekler (onay kutusu, onay düğmesi) birinci tekil şahısla yazılır:
  "KVKK aydınlatma metnini okudum", "Yeni fiyatı onaylıyorum".

## 3. Biçimler

| Öğe             | Biçim                 | Örnek                | Not                                                                              |
| --------------- | --------------------- | -------------------- | -------------------------------------------------------------------------------- |
| Tarih (kısa)    | G Aaa YYYY            | 12 Oca 2027          | Ay kısaltması 3 harf: Oca, Şub, Mar, Nis, May, Haz, Tem, Ağu, Eyl, Eki, Kas, Ara |
| Tarih + gün     | Gün, G Aaa YYYY       | Cum, 15 Oca 2027     | Gün adı yalnız uçuş/konaklama tarihinde; aralık ve zaman damgasında yok          |
| Saat            | SS:DD (24 saat)       | 14:30                | Uçuş saatleri yerel saattir ("saatler yerel" notu)                               |
| Tarih + saat    | G Aaa YYYY SS:DD      | 19 Ara 2026 11:18    | Zaman damgası Türkiye saatiyle; gerekiyorsa "(TR saati)"                         |
| Tarih aralığı   | G Aaa – G Aaa YYYY    | 19 Kas – 19 Ara 2026 | Uzun tire (–), iki yanında boşluk                                                |
| Form tarihi     | GG.AA.YYYY            | 05.03.1990           | Yalnız giriş alanında                                                            |
| Para            | 1.234,56 TL           | 2.096,00 TL          | Binlik nokta, ondalık virgül, kuruş her zaman 2 hane, "TL" sonda ve boşluklu     |
| Para (yuvarlak) | 2.400 TL              | 2.400 TL altı        | Yalnız filtre eşiği gibi yaklaşık değerlerde                                     |
| Süre            | 1 sa 5 dk             | 2 sa, 45 dk          | "sa" ve "dk" noktasız                                                            |
| Göreli zaman    | 7 dk önce doğrulandı  | az önce doğrulandı   | 60 dk üstü "3 sa önce", 24 sa üstü tarih                                         |
| Ağırlık         | 8 kg                  | 2 × 23 kg            | Çarpı işareti (×), iki yanında boşluk                                            |
| Yaş aralığı     | 2–11 yaş              | 0–1 yaş              | Kısa tire (–), boşluksuz                                                         |
| Yüzde           | %10                   | tutarın %10 kadarı   | Yüzde işareti önde. **Fırsat/indirim bağlamında hiç kullanılmaz**                |
| Kodlar          | Büyük harf, boşluksuz | IST, MCK6B2586       | Havalimanı kodu şehirle birlikte: "İstanbul (IST)"                               |

**Para birimi notu:** Şu an uygulama `Intl.NumberFormat('tr-TR', { currency: 'TRY' })` çıktısı olan "₺1.234,56"
biçimini gösteriyor. Rehberin hedefi "1.234,56 TL". Gerekçe: "TL" Türkçe metinde daha yaygın; ekran okuyucular "₺"
simgesini tutarsız okuyor (bazıları hiç okumuyor). Geçiş `src/lib/format.ts` üzerinden yapılacak ve testlerin
güncellenmesi gerekiyor (FG-05). Geçiş yapılana kadar iki biçim bir arada kullanılmaz; katalog metinleri tutarı her
zaman parametre olarak alır.

## 4. Büyük harf ve noktalama

- Başlıklar, düğmeler, sekmeler ve rozetler **cümle düzeninde** yazılır: yalnız ilk harf büyük ("Rezervasyon durumu",
  "Uçuş ara"). Her kelimenin baş harfi büyütülmez. Tamamı büyük harf kullanılmaz (önceki "SANDBOX ödeme sayfası"
  düzeltildi).
- Türkçe büyük/küçük harf: i → İ, ı → I. Büyütme kod tarafında `toLocaleUpperCase('tr-TR')` ile yapılır.
- Tam cümle olan metin noktayla biter. Düğme, başlık, rozet, etiket ve tek satırlık yardımcı ipucu noktasız yazılır.
- İki nokta üst üste sonrası tam cümle gelirse büyük harfle başlar ("İç hat uçuşu: Adları kimlikteki gibi yazın.").
- Ayırıcı olarak orta nokta kullanılır, iki yanında boşluk bırakılır: "Taban 1.540,00 TL · Vergi 397,20 TL". Ayırıcı
  satır başında kalmamalı. Ayrı öğe olarak çizilen parçalar ayırıcıyla başlamaz (bkz. `common.priceVerified`
  düzeltmesi).
- Tırnak işareti olarak Türkçe çift tırnak “ ” kullanılır. Arayüzdeki bir öğeye atıf yapılırken düğme adı tırnak içinde
  aynen yazılır: “Fiyatı şimdi doğrula”.
- Ok işareti (→) yalnız güzergâhta kullanılır: "İstanbul → Antalya".

## 5. Mesaj türleri

| Tür            | Kalıp                                                         | Örnek                                                                                    |
| -------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Alan hatası    | [Ne yanlış]. [Nasıl düzelir] (gerekirse örnek)                | "Geçerli bir cep telefonu girin (ör. 0555 123 45 67)."                                   |
| Form özeti     | [Kaç yerde] sorun var. [Nereye bakılmalı]                     | "2 bölümde eksik veya hatalı bilgi var. Alanların altındaki açıklamalara göre düzeltin." |
| Sistem hatası  | [Ne oldu]. [Kullanıcı ne yapabilir]                           | "Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin."               |
| Boş durum      | [Neden boş] + [Sonraki adım]                                  | "Henüz favoriniz yok" + "Kalp simgesine dokunarak…"                                      |
| Yükleniyor     | [Nesne] + "yükleniyor/aranıyor" (üç nokta bileşen ekler)      | "Uçuşlar aranıyor…"                                                                      |
| Durum başlığı  | [Şu anki durum]. [Kesin mi değil mi]. [Sonra ne olacak]       | "Sağlayıcı onayı bekleniyor. Rezervasyon henüz kesin değil; …"                           |
| Onay penceresi | Başlık = karar; gövde = sonuç; birincil düğme = karar + tutar | "Yeni fiyatı onaylıyorum: 2.054,00 TL" / "Şimdi onaylama"                                |

Hata metninde iç kod (409, PRICE_CHANGED, idempotency) kullanıcıya gösterilmez.

## 6. Güven ve şeffaflık kuralları

1. **Toplam fiyat önce.** Her fiyatın yanında "vergi ve servis bedeli dahil" yazar. Kırılım üç kalemdir: "Taban
   ücret", "Vergiler", "Servis bedeli ve zorunlu ücretler".
2. **Doğrulama zamanı.** Fiyatın en son ne zaman doğrulandığı her teklifte görünür: "Fiyat 7 dk önce doğrulandı".
   Fiyat bağlamında fiil **doğrulamak**tır. "Teyit" kullanılmaz (önceki metinlerde ikisi karışıktı, tek terime indirildi).
3. **Sağlayıcı.** "Sağlayıcı: <ad>" ve test ortamında "Test verisi, gerçek satış yok" rozeti. Ham kimlik
   (`mock-ucus-a`) gösterilmez.
4. **Test ortamı açıklığı.** Kullanıcıya dönük metinde "mock" yerine "test verisi / test", "sandbox" yerine "deneme
   (sandbox)" denir. "mock" kelimesi yalnız geliştirici ekranında ve kodda kalır. Gerçek bir entegrasyon varmış gibi
   yazılmaz.
5. **Kesin rezervasyon dili** ("Rezervasyonunuz kesinleşti", "Kesin rezervasyon") **yalnız `isConfirmed === true`**
   iken kullanılır. Diğer bütün durum mesajları "henüz kesin değil" bilgisini açıkça içerir.
6. **Provizyon ≠ tahsilat.** Provizyon aşamasında "ödemeniz alındı" denmez. Bunun yerine "provizyon alındı, tutar
   henüz tahsil edilmedi" denir.
7. **Fiyat değişimi.** Eski ve yeni toplam yan yana gösterilir, fark TL olarak ve yönüyle yazılır ("Fiyat 116,80 TL
   arttı."). Onay düğmesi yeni tutarı içerir. Reddetme seçeneği nötr dille yazılır.
8. **İade/iptal.** Kısa ve olgusal: "İade edilemez", "26 Ara 2026 14:00 (TR saati) tarihine kadar ücretsiz iptal".
   Hukuki yorum yapılmaz; cayma hakkı ve mesafeli satış metinleri hukuk onayıyla gelir (yer tutucu).
9. **Fırsat.** Yüzde indirim, "indirim", "kampanya", üstü çizili fiyat **yok**. Tek biçim: "Son 30 günün referans
   fiyatından X TL düşük (<birim> için)", ardından referansın kaynağı (Fırsatmeydanı'nın kendi gözlemleri), yöntemi
   (ortanca/medyan), gözlem sayısı ve tarih aralığı. Gerekçe: `docs/arastirma/05_mevzuat.md`.

## 7. Terim sözlüğü

| Terim                    | Kullanılacak biçim                                                                | Kullanıcıya açıklaması (gerektiğinde)                                                        | Kullanılmayacak              |
| ------------------------ | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------------------- |
| PNR                      | "Rezervasyon kodu (PNR)"                                                          | Havayolunun rezervasyonunuza verdiği kod; check-in ve havayolu işlemlerinde kullanılır.      | "PNR no", "booking ref"      |
| Voucher                  | "Konaklama belgesi (voucher)"                                                     | Otele girişte gösterilen, rezervasyonu kanıtlayan belge.                                     | "Fiş", "kupon"               |
| Rezervasyon kodu         | Sağlayıcının verdiği kod (PNR/voucher)                                            | Yalnız kesinleşen rezervasyonda vardır.                                                      | —                            |
| İşlem no                 | Fırsatmeydanı'nın iç kaydı (`bk_…`)                                               | Destek ekibiyle yazışırken kullanılır; rezervasyon kodu değildir.                            | "Rezervasyon no" (karışıyor) |
| Provizyon                | "Provizyon alındı (tutar bloke, tahsil edilmedi)"                                 | Tutar kartınızda ayrılır ama henüz çekilmez; rezervasyon olmazsa serbest bırakılır.          | "Ödeme alındı"               |
| Tahsilat                 | "Tahsil edildi", "Tahsilat tamamlandı"                                            | Tutar kartınızdan çekildi.                                                                   | "Ödendi" (belirsiz)          |
| İade                     | "İade", "iade edildi", "iade ediliyor"                                            | Ödenen tutarın kısmen ya da tamamen geri verilmesi.                                          | "Geri ödeme", "refund"       |
| İptal                    | "İptal", "iptal talebi"                                                           | Rezervasyonun sona erdirilmesi; talep ≠ gerçekleşmiş iptal.                                  | —                            |
| Cayma hakkı              | "Cayma hakkı"                                                                     | **Hukukla netleşecek.** Seyahat hizmetlerinde istisnalar var; metin hukuk onayıyla yazılır.  | Kendi yorumumuz              |
| Sağlayıcı                | "Sağlayıcı"                                                                       | Bileti veya odayı satan havayolu, otel ya da toptancı.                                       | "Tedarikçi" (iç terim)       |
| Taban ücret              | "Taban ücret"                                                                     | Vergi ve ücretler hariç bilet/oda ücreti.                                                    | "Net fiyat"                  |
| Servis bedeli            | "Servis bedeli ve zorunlu ücretler"                                               | Fırsatmeydanı ve sağlayıcının zorunlu ücretleri.                                             | "Hizmet bedeli" (karışık)    |
| Toplam                   | "Toplam (vergi ve servis bedeli dahil)"                                           | Ödeyeceğiniz tutarın tamamı.                                                                 | "Fiyat" (yalnız)             |
| Referans fiyat           | "Son 30 günün referans fiyatı"                                                    | Kendi fiyat gözlemlerimizin ortanca değeri (medyan).                                         | "Normal fiyat", "eski fiyat" |
| Doğrulamak               | "Fiyatı doğrula", "7 dk önce doğrulandı"                                          | Fiyat ve yer durumunun sağlayıcıda yeniden sorulması.                                        | "Teyit etmek", "reprice"     |
| Doğrulanmış fırsat       | "Doğrulanmış fırsat"                                                              | Fiyatı son 15 dakikada doğrulanmış ve referans fiyatın belirgin biçimde altında olan teklif. | "Süper fırsat", "indirim"    |
| Aktarma                  | "Aktarmasız", "1 aktarma"                                                         | —                                                                                            | "Direkt", "non-stop"         |
| Kayıtlı bagaj / Kabin    | "Kayıtlı bagaj 20 kg", "Kabin 8 kg"                                               | —                                                                                            | "Bagaj hakkı yok"            |
| Pansiyon                 | "Yalnız oda", "Oda + kahvaltı", "Yarım pansiyon", "Tam pansiyon", "Her şey dahil" | —                                                                                            | "BB", "HB", "AI"             |
| Misafir                  | "Misafir olarak devam"                                                            | Üye olmadan rezervasyon; kayıtlar bu cihazda listelenir.                                     | "Ziyaretçi"                  |
| Yolcu / Konuk            | Uçuşta "yolcu", otelde "konuk"                                                    | —                                                                                            | Karıştırmak                  |
| Deneme ödemesi (sandbox) | "Deneme (sandbox) ödeme sayfası"                                                  | Gerçek ödeme alınmayan test sayfası.                                                         | "SANDBOX", "mock ödeme"      |
| Test verisi              | "Test verisi, gerçek satış yok"                                                   | Kurgusal sağlayıcı verisi.                                                                   | "Mock" (kullanıcıya)         |

## 8. Bildirim e-postaları (mock)

Test sürümünde e-postalar gönderilmez, yalnız kaydedilir. Metinleri sunucu üretiyor (bu katalogda değil). Aynı
kurallar geçerlidir:

- Konu satırı = durum + güzergâh: "Rezervasyonunuz kesinleşti: İstanbul → Antalya, 26 Ara 2026". "Kesinleşti" yalnız
  `isConfirmed === true` olayında kullanılır.
- Bekleyen durumlar için: "Rezervasyonunuz sağlayıcı onayı bekliyor (henüz kesin değil)".
- Gövdede: toplam, rezervasyon kodu (varsa), işlem no, iptal/iade koşulunun kısa özeti, durum sayfasına bağlantı.
- Altbilgi: KVKK ve iletişim bilgisi yer tutucusu. Bu kısım **hukukla netleşecek**.
- Pazarlama içeriği yalnız açık onay vermiş kullanıcıya gönderilir; işlem e-postasına reklam eklenmez.

Sunucu şablonlarının bu rehbere göre gözden geçirilmesi backend görevidir (orkestratöre not).

## 9. Hukuki metinler

KVKK aydınlatma metni, açık rıza, ticari elektronik ileti onayı, mesafeli satış sözleşmesi, ön bilgilendirme formu,
iptal/iade ve cayma koşulları **yazılmaz**. Arayüzde yalnız yer tutucu ve "hukuki inceleme sonrası yayımlanacaktır"
notu bulunur. Katalogdaki `account.kvkk`, `account.marketing`, `cancellation.refundNote` metinlerinin son hali de hukuk
onayına bağlıdır.
