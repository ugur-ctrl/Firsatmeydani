# Geçici görsel dil

Durum: **geçici**. Marka kimliği hâlâ açık bir karar (`docs/MIMARI_OZET.md` #4). Bu belge o karar verilene kadar
ekranların tutarlı, okunaklı ve erişilebilir kalması için yazıldı. Rakip sitelerin (Enuygun, Ucuzabilet, ETS, Jolly
vb.) renkleri, logoları, ikonları ve düzenleri referans alınmadı. Palet, sistem yazı tipi ve harf işareti nötr ve
özgündür.

Token'ların tek kaynağı `apps/mobile/src/theme/tokens.ts`. Bu belge o dosyayı açıklar ve koyu temayı **öneri** olarak
tanımlar. Koyu tema henüz kodda yok; uygulanması `FRONTEND_GOREVLERI.md` içinde FG-09 olarak duruyor.

## 1. İlkeler

1. **Önce bilgi, sonra süs.** Toplam fiyat, koşul ve durum metni her zaman renkten önce gelir. Renk yalnız anlamı
   pekiştirir, tek başına anlam taşımaz (WCAG 1.4.1).
2. **Yeşil yalnız iki anlamda kullanılır:** "doğrulanmış fırsat" ve "kesin/başarılı" sonuç. Normal teklifte yeşil
   kullanılmaz. Üstü çizili fiyat, yüzde rozeti ve kırmızı "indirim" vurgusu da kullanılmaz.
3. **Uyarı sarısı test ortamını ve dikkat isteyen bilgiyi gösterir.** Satış baskısı için kullanılmaz (sahte aciliyet yok).
4. **Sakin yüzeyler.** Gölge yerine ince kenarlık ve zemin farkı kullanılır. Kartlar birbirinden boşlukla ayrılır.
5. **Dokunma hedefi en az 44×44 pt** (`MIN_TOUCH`). Takvim hücresi gibi sıkışık ızgaralarda genişlik en az 24 px
   (WCAG 2.5.8), yükseklik 44 pt.

## 2. Renk token'ları

| Token            | Açık (mevcut) | Koyu (öneri) | Kullanım                                             |
| ---------------- | ------------- | ------------ | ---------------------------------------------------- |
| `background`     | `#F4F6F8`     | `#0F141A`    | Ekran zemini                                         |
| `surface`        | `#FFFFFF`     | `#171D25`    | Kart, form, üst çubuk                                |
| `surfaceAlt`     | `#EEF1F5`     | `#212A35`    | İkincil alan, iskelet                                |
| `ink`            | `#1A2330`     | `#E8EDF3`    | Ana metin                                            |
| `inkMuted`       | `#4A5565`     | `#A9B4C2`    | Yardımcı metin, kırılım, zaman                       |
| `inkInverse`     | `#FFFFFF`     | `#0F141A`    | Dolu düğme ve rozet üstündeki metin                  |
| `border`         | `#D5DCE4`     | `#2E3846`    | Kart kenarı (dekoratif, kontrast şartı yok)          |
| `inputBorder`    | `#717C8A`     | `#7D8897`    | Form alanı, seçilmemiş çip kenarı (≥3:1)             |
| `primary`        | `#0B5CAD`     | `#7AB8F5`    | Birincil eylem, bağlantı, seçili durum               |
| `primaryPressed` | `#084887`     | `#A6CFF8`    | Basılı birincil düğme                                |
| `primarySoft`    | `#E3EEF9`     | `#16314F`    | Bilgi notu, tür rozeti zemini                        |
| `deal`           | `#0E6B47`     | `#5CCB95`    | Yalnız "Doğrulanmış fırsat" rozeti ve referans farkı |
| `dealSoft`       | `#E2F3EB`     | `#113324`    | Fırsat zemini                                        |
| `warningSoft`    | `#FFF4D6`     | `#3A2C0B`    | Test sürümü bandı, sağlayıcı uyarısı                 |
| `warningText`    | `#6E4400`     | `#F5CF7A`    | Uyarı zemini üstündeki metin                         |
| `danger`         | `#B42318`     | `#FF8A80`    | Alan hatası, ödeme/rezervasyon başarısız             |
| `dangerSoft`     | `#FDECEA`     | `#3D1714`    | Hata özeti zemini                                    |
| `success`        | `#0E6B47`     | `#5CCB95`    | Yalnız `isConfirmed === true` "kesinleşti" bildirimi |
| `successSoft`    | `#E2F3EB`     | `#113324`    | Kesinleşti bildirimi zemini                          |
| `mockSoft`       | `#EEF0F3`     | `#252C36`    | "Test verisi" rozeti zemini                          |
| `mockText`       | `#3D4652`     | `#C5CDD8`    | "Test verisi" rozeti metni                           |
| `focus`          | `#0B5CAD`     | `#7AB8F5`    | Klavye odak halkası (web), en az 2 px, 2 px boşluklu |

Koyu temada dolu düğmelerin metni koyu (`inkInverse = #0F141A`) olur. Açık tonlu birincil rengin üstünde beyaz metin
yeterli kontrast vermez. Koyu tema sistem ayarını izler (`useColorScheme`); elle seçim düğmesi ilk sürümde gerekmez.

## 3. Kontrast oranları (hesaplanmış)

Yöntem: WCAG 2.1 bağıl parlaklık formülü (sRGB, 0,03928 eşiği). Açık temadaki metin çiftleri
`apps/mobile/src/theme/tokens.test.ts` ile zaten test ediliyor. Koyu tema için aynı test FG-09'da eklenecek.
Eşikler: normal metin 4,5:1, büyük metin (≥18,66 px kalın / ≥24 px) 3:1, UI bileşeni ve odak göstergesi 3:1.

| Ön plan / zemin                | Açık  | Koyu  | Eşik | Sonuç                                  |
| ------------------------------ | ----- | ----- | ---- | -------------------------------------- |
| ink / surface                  | 15,82 | 14,40 | 4,5  | Geçer                                  |
| ink / background               | 14,61 | 15,71 | 4,5  | Geçer                                  |
| ink / surfaceAlt               | 13,97 | 12,33 | 4,5  | Geçer                                  |
| ink / warningSoft              | 14,44 | 11,55 | 4,5  | Geçer                                  |
| ink / primarySoft              | 13,46 | 11,25 | 4,5  | Geçer                                  |
| inkMuted / surface             | 7,56  | 8,07  | 4,5  | Geçer                                  |
| inkMuted / background          | 6,98  | 8,80  | 4,5  | Geçer                                  |
| inkMuted / surfaceAlt          | 6,67  | 6,91  | 4,5  | Geçer                                  |
| inkMuted / mockSoft            | 6,62  | 6,70  | 4,5  | Geçer                                  |
| primary / surface              | 6,67  | 8,07  | 4,5  | Geçer                                  |
| primary / background           | 6,16  | 8,81  | 4,5  | Geçer                                  |
| primary / surfaceAlt           | 5,89  | 6,91  | 4,5  | Geçer                                  |
| primary / primarySoft          | 5,67  | 6,31  | 4,5  | Geçer                                  |
| inkInverse / primary           | 6,67  | 8,81  | 4,5  | Geçer                                  |
| inkInverse / primaryPressed    | 9,18  | 11,36 | 4,5  | Geçer                                  |
| deal / surface                 | 6,54  | 8,42  | 4,5  | Geçer                                  |
| deal / dealSoft                | 5,68  | 6,85  | 4,5  | Geçer                                  |
| inkInverse / deal              | 6,54  | 9,19  | 4,5  | Geçer                                  |
| danger / surface               | 6,57  | 7,43  | 4,5  | Geçer                                  |
| danger / dangerSoft            | 5,75  | 6,91  | 4,5  | Geçer                                  |
| inkInverse / danger            | 6,57  | 8,10  | 4,5  | Geçer                                  |
| warningText / warningSoft      | 7,70  | 9,12  | 4,5  | Geçer                                  |
| success / successSoft          | 5,68  | 6,85  | 4,5  | Geçer                                  |
| mockText / mockSoft            | 8,37  | 8,78  | 4,5  | Geçer                                  |
| inputBorder / surface          | 4,24  | 4,71  | 3,0  | Geçer                                  |
| inputBorder / background       | 3,91  | 5,14  | 3,0  | Geçer                                  |
| focus / surface                | 6,67  | 8,07  | 3,0  | Geçer                                  |
| focus / background             | 6,16  | 8,81  | 3,0  | Geçer                                  |
| border / surface (kart kenarı) | 1,38  | 1,43  | —    | Dekoratif; kart sınırı anlam taşımıyor |

Not: `border` yalnız kart çerçevesi için kullanılmalı. Etkileşimli bir öğenin (çip, alan, onay kutusu) sınırı için
`inputBorder` veya `primary` kullanılmalı (WCAG 1.4.11).

## 4. Tipografi

Sistem yazı tipi kullanılır (iOS SF Pro, Android Roboto, web sistem yığını). Türkçe karakterlerin (ğ, ı, İ, ş, ç, ö, ü)
hepsi destekleniyor. Marka yazı tipi marka kararıyla birlikte seçilecek.

| Token        | Boyut / satır | Kalınlık | Kullanım                                      |
| ------------ | ------------- | -------- | --------------------------------------------- |
| `display`    | 26 / 32       | 700      | Ekran üst başlığı (seyrek)                    |
| `title`      | 20 / 26       | 700      | Kart başlığı, "Fiyat değişti"                 |
| `heading`    | 17 / 23       | 600      | Bölüm başlığı, form grubu                     |
| `body`       | 15 / 21       | 400      | Gövde metni                                   |
| `bodyStrong` | 15 / 21       | 600      | Vurgulu gövde, çip etiketi                    |
| `small`      | 13 / 18       | 400      | Kırılım, sağlayıcı, zaman, yardımcı metin     |
| `price`      | 22 / 28       | 700      | Toplam fiyat (her kartta tek bir büyük tutar) |

Kurallar:

- Dinamik yazı boyutu açık kalır, üst sınır `MAX_FONT_SCALE = 2`. Sabit yükseklikli metin kutusu kullanılmaz.
- `small` (13 px) güvenle ilgili zorunlu bilgide de kullanılıyor (kırılım, doğrulama zamanı). Bu bilgiler hiçbir
  zaman 13 px'ten küçük yazılmaz ve `inkMuted`'dan daha açık renk almaz.
- Tutarlarda rakam genişliği sabit olmalı (`fontVariant: ['tabular-nums']`). Bu, önce/sonra fiyat karşılaştırmasında
  hizalamayı korur (FG-12).
- Büyük harfle yazılmış başlık kullanılmaz (bkz. `METIN_REHBERI.md` §4).

## 5. Boşluk, köşe, yükselti

| Boşluk | xxs | xs  | sm  | md  | lg  | xl  | xxl |
| ------ | --- | --- | --- | --- | --- | --- | --- |
| px     | 2   | 4   | 8   | 12  | 16  | 24  | 32  |

- Ekran kenar boşluğu `lg` (16). Kartlar arası `md` (12). Kart içi `lg`.
- Köşe: `sm 6` (rozet), `md 10` (düğme, alan), `lg 14` (kart), `pill` (çip). Çip ile düğmeyi ayırt etmek için
  düğmede `pill` kullanılmaz.
- Yükselti: gölge yok. Kart = `surface` + 1 px `border`. Vurgulanan kart (ör. "Yeni toplam") = 2 px `primary`.
  Modal ve alt sayfa gelirse tek bir gölge düzeyi tanımlanacak (marka kararıyla birlikte).
- İçerik genişliği masaüstünde en fazla 960 px (`CONTENT_MAX_WIDTH`).

## 6. İkon ilkeleri

- Tek bir açık lisanslı, çizgi (outline) ikon seti kullanılır (öneri: MIT/ISC lisanslı bir set, ör. Lucide veya
  Feather türevi; seçim marka kararına bağlı). Unicode karakterle ikon (⌕ ◆ ♡ ●) kullanılmaz. Bu karakterler
  platforma göre farklı çizilir ve ekran okuyucuda anlamsız okunur. Şu anki sekme çubuğu buna örnek
  (bkz. UX-07, FG-06).
- İkon her zaman metin etiketiyle birlikte kullanılır. Yalnız ikon olan düğmede (favori kalbi, geri oku)
  `accessibilityLabel` zorunludur.
- Boyut 20–24 pt, çizgi kalınlığı 2. Rengi metinle aynıdır, seçili durumda `primary` olur.
- Fırsat için alev, saat veya "sıcak" gibi aciliyet ikonları kullanılmaz.

## 7. Hareket

- Süreler: mikro geri bildirim 100–150 ms, geçiş 200–250 ms, iskelet nabzı 700 ms.
- İşletim sisteminde "hareketi azalt" açıksa nabız, kayma ve sayaç animasyonları kapatılır, yalnız opaklık değişimi
  kalır (`AccessibilityInfo.isReduceMotionEnabled`, web'de `prefers-reduced-motion`). Şu an iskelet animasyonu bu
  ayarı dikkate almıyor (UX-11, FG-11).
- Sahte geri sayım ve yanıp sönen fiyat kullanılmaz.

## 8. Geçici marka öğeleri

- Ad: "Fırsatmeydanı" (metin olarak). İşaret: mavi kare içinde "F" harfi. Bu yalnız yer tutucudur.
- Slogan: "Şeffaf fiyat, açık koşullar" (önceki "Açıklanabilir fiyat, şeffaf koşullar" daha akıcı hale getirildi).
- Marka kararında Uğur'un netleştirmesi gerekenler: logo ve işaret, birincil renk (mavi korunacak mı), marka yazı
  tipi, slogan, ikon seti. Ad için marka/tescil kontrolü de gerekiyor (hukuk).
