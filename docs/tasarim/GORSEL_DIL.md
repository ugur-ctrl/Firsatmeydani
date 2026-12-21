# Görsel dil

Durum: **marka yönü seçildi, kesinleşmedi.** Uğur 21.12.2026'da "A · Meydan + C · Bilet" birleşimini seçti
(`docs/MIMARI_OZET.md`). Birleşik yön aşağıdaki "Marka: Meydan + Bilet" bölümünde tanımlı. Renk değerleri
`apps/mobile/src/theme/tokens.ts`'e işlendi. Logo, son renk ayarı ve yazı tipi yüklemesi kesinleşme adımlarını bekliyor
(bkz. "Kesinleşmeden önce"). Rakip sitelerin (Enuygun, Ucuzabilet, ETS, Jolly vb.) renkleri, logoları, ikonları ve
düzenleri referans alınmadı.

Token'ların tek kaynağı `apps/mobile/src/theme/tokens.ts`. Bu belge o dosyayı açıklar ve koyu temayı **öneri** olarak
tanımlar. Koyu tema henüz kodda yok; uygulanması `FRONTEND_GOREVLERI.md` içinde FG-09 olarak duruyor.

## 1. İlkeler

1. **Önce bilgi, sonra süs.** Toplam fiyat, koşul ve durum metni her zaman renkten önce gelir. Renk yalnız anlamı
   pekiştirir, tek başına anlam taşımaz (WCAG 1.4.1).
2. **Zeytin yeşili yalnız iki anlamda kullanılır:** "doğrulanmış fırsat" ve "kesin/başarılı" sonuç. Normal teklifte yeşil
   kullanılmaz. Üstü çizili fiyat, yüzde rozeti ve kırmızı "indirim" vurgusu da kullanılmaz.
3. **Kehribar uyarı rengi test ortamını ve dikkat isteyen bilgiyi gösterir.** Satış baskısı için kullanılmaz (sahte aciliyet yok).
4. **Sakin yüzeyler.** Gölge yerine ince kenarlık ve zemin farkı kullanılır. Kartlar birbirinden boşlukla ayrılır.
5. **Marka rengi eylem rengi değildir.** Kiremit yalnız marka alanında, turkuaz etkileşimde, mandalina yalnız
   dekorda. Hata, uyarı ve fırsat renkleri bu üçünden ayrışır (bkz. §8.4).
6. **Dokunma hedefi en az 44×44 pt** (`MIN_TOUCH`). Takvim hücresi gibi sıkışık ızgaralarda genişlik en az 24 px
   (WCAG 2.5.8), yükseklik 44 pt.

## 2. Renk token'ları

| Token            | Açık (uygulandı) | Koyu (öneri) | Marka adı              | Kullanım                                                                |
| ---------------- | ---------------- | ------------ | ---------------------- | ----------------------------------------------------------------------- |
| `background`     | `#FBF7F2`        | `#14161C`    | Krem (C), açıltılmış   | Ekran zemini                                                            |
| `surface`        | `#FFFFFF`        | `#1C1F27`    | —                      | Kart, form, üst çubuk                                                   |
| `surfaceAlt`     | `#F4EDE4`        | `#262A33`    | Kum (A), açıltılmış    | İkincil alan, iskelet                                                   |
| `ink`            | `#1F2430`        | `#EDE9E3`    | Gece (C)               | Ana metin                                                               |
| `inkMuted`       | `#575563`        | `#B3ADA5`    | —                      | Yardımcı metin, kırılım, zaman                                          |
| `inkInverse`     | `#FFFFFF`        | `#14161C`    | —                      | Dolu düğme, marka işareti ve rozet üstündeki metin                      |
| `border`         | `#E6DCCF`        | `#353A45`    | —                      | Kart kenarı (dekoratif, kontrast şartı yok)                             |
| `inputBorder`    | `#7C7269`        | `#857D74`    | —                      | Form alanı, seçilmemiş çip kenarı (≥3:1)                                |
| `brand` (yeni)   | `#B5432C`        | `#E07A5F`    | Kiremit (A)            | Yalnız marka işareti, logo alanı, uygulama simgesi                      |
| `primary`        | `#006E73`        | `#5FC4C4`    | Ege turkuazı (C), koyu | Birincil eylem, bağlantı, seçili durum                                  |
| `primaryPressed` | `#00555A`        | `#8FD8D6`    | —                      | Basılı birincil düğme                                                   |
| `primarySoft`    | `#E1F1F0`        | `#123638`    | —                      | Bilgi notu, tür rozeti zemini                                           |
| `deal`           | `#3D6B21`        | `#9CC76E`    | Zeytin yaprağı (A)     | Yalnız "Doğrulanmış fırsat" rozeti ve referans farkı                    |
| `dealSoft`       | `#EAF2E1`        | `#22311A`    | —                      | Fırsat zemini                                                           |
| `warningSoft`    | `#FFF4D6`        | `#3A2C0B`    | Kehribar               | Test sürümü bandı, sağlayıcı uyarısı                                    |
| `warningText`    | `#6E4400`        | `#F5CF7A`    | Kehribar               | Uyarı zemini üstündeki metin                                            |
| `danger`         | `#A8174F`        | `#FF8FB0`    | Ahududu                | Alan hatası, ödeme/rezervasyon başarısız                                |
| `dangerSoft`     | `#FCE9EF`        | `#3D1424`    | —                      | Hata özeti zemini                                                       |
| `success`        | `#3D6B21`        | `#9CC76E`    | Zeytin yaprağı         | Yalnız `isConfirmed === true` "kesinleşti" bildirimi                    |
| `successSoft`    | `#EAF2E1`        | `#22311A`    | —                      | Kesinleşti bildirimi zemini                                             |
| `mockSoft`       | `#EFEAE3`        | `#2A2D35`    | —                      | "Test verisi" rozeti zemini                                             |
| `mockText`       | `#4A4540`        | `#CFC9C1`    | —                      | "Test verisi" rozeti metni                                              |
| `focus`          | `#006E73`        | `#5FC4C4`    | Ege turkuazı           | Klavye odak halkası (web), en az 2 px, 2 px boşluklu                    |
| (token değil)    | `#FF8A3D`        | `#FF8A3D`    | Mandalina (C)          | Vurgu; yalnız dekor (bkz. §8.2). Üstünde metin her zaman Gece `#1F2430` |

Önceki geçici palet (mavi `#0B5CAD`, yeşil `#0E6B47`, kırmızı `#B42318`) git geçmişinde duruyor (`6a96106`).

Koyu temada dolu düğmelerin metni koyu (`inkInverse = #14161C`) olur. Açık tonlu birincil rengin üstünde beyaz metin
yeterli kontrast vermez. Koyu tema sistem ayarını izler (`useColorScheme`); elle seçim düğmesi ilk sürümde gerekmez.

## 3. Kontrast oranları (hesaplanmış)

Yöntem: WCAG 2.1 bağıl parlaklık formülü (sRGB, 0,03928 eşiği). Açık temadaki metin çiftleri
`apps/mobile/src/theme/tokens.test.ts` ile zaten test ediliyor. Koyu tema için aynı test FG-09'da eklenecek.
Eşikler: normal metin 4,5:1, büyük metin (≥18,66 px kalın / ≥24 px) 3:1, UI bileşeni ve odak göstergesi 3:1.

| Ön plan / zemin                    | Açık  | Koyu  | Eşik |
| ---------------------------------- | ----- | ----- | ---- |
| ink / surface                      | 15,52 | 13,62 | 4,5  |
| ink / background                   | 14,55 | 14,95 | 4,5  |
| ink / surfaceAlt                   | 13,36 | 11,88 | 4,5  |
| ink / warningSoft                  | 14,16 | 11,24 | 4,5  |
| ink / primarySoft                  | 13,33 | 10,78 | 4,5  |
| inkMuted / surface                 | 7,28  | 7,40  | 4,5  |
| inkMuted / background              | 6,82  | 8,13  | 4,5  |
| inkMuted / surfaceAlt              | 6,27  | 6,46  | 4,5  |
| inkMuted / mockSoft                | 6,08  | 6,19  | 4,5  |
| primary / surface                  | 6,04  | 7,99  | 4,5  |
| primary / background               | 5,66  | 8,77  | 4,5  |
| primary / surfaceAlt               | 5,20  | 6,97  | 4,5  |
| primary / primarySoft              | 5,19  | 6,32  | 4,5  |
| inkInverse / primary               | 6,04  | 8,77  | 4,5  |
| inkInverse / primaryPressed        | 8,58  | 11,16 | 4,5  |
| deal / surface                     | 6,32  | 8,48  | 4,5  |
| deal / background                  | 5,92  | 9,31  | 4,5  |
| deal / dealSoft                    | 5,50  | 7,10  | 4,5  |
| inkInverse / deal                  | 6,32  | 9,31  | 4,5  |
| danger / surface                   | 7,24  | 7,69  | 4,5  |
| danger / background                | 6,79  | 8,45  | 4,5  |
| danger / dangerSoft                | 6,22  | 7,41  | 4,5  |
| inkInverse / danger                | 7,24  | 8,45  | 4,5  |
| warningText / warningSoft          | 7,70  | 9,12  | 4,5  |
| success / successSoft              | 5,50  | 7,10  | 4,5  |
| mockText / mockSoft                | 7,92  | 8,38  | 4,5  |
| inkInverse / brand                 | 5,52  | 6,13  | 4,5  |
| brand / surface                    | 5,52  | 5,58  | 4,5  |
| brand / background                 | 5,18  | 6,13  | 4,5  |
| Gece `#1F2430` / mandalina (vurgu) | 6,62  | 6,62  | 4,5  |
| inputBorder / surface              | 4,70  | 4,07  | 3    |
| inputBorder / background           | 4,41  | 4,46  | 3    |
| focus / surface                    | 6,04  | 7,99  | 3    |
| focus / background                 | 5,66  | 8,77  | 3    |
| mandalina / surface (yalnız dekor) | 2,35  | 7,03  | —    |
| border / surface (kart kenarı)     | 1,35  | 1,45  | —    |

Tablodaki eşikli satırların hepsi her iki temada geçer. Eşiksiz (—) satırlar metin taşımaz. Mandalina beyaz zeminde
2,35:1 verdiği için açık temada metin, ikon veya anlam taşıyan çizgi olarak **kullanılmaz**; yalnız dolgu (üstünde
Gece metniyle 6,62:1) ya da dekor olur. Hesap betiği: WCAG 2.1 bağıl parlaklık. Açık temanın metin çiftleri ile
`brand`, `background` ve `inputBorder` çiftleri `tokens.test.ts`'te test ediliyor.

Not: `border` yalnız kart çerçevesi için kullanılmalı. Etkileşimli bir öğenin (çip, alan, onay kutusu) sınırı için
`inputBorder` veya `primary` kullanılmalı (WCAG 1.4.11).

## 4. Tipografi

Şu an sistem yazı tipi kullanılıyor (iOS SF Pro, Android Roboto, web sistem yığını). Marka yazı tipleri §8.3'te seçildi: başlık ve kelime markası **Outfit**, arayüz ve rakamlar **Inter**. Bu aşamada yazı tipi paketi
eklenmedi; yükleme FG-21'de. Aşağıdaki boyutlar iki yazı tipiyle de geçerli.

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

## 8. Marka: Meydan + Bilet

Kaynak: marka önerileri sayfası (https://claude.ai/artifact/8Fa6nP6wvCKeDhu2jKT7z6). A · Meydan: kiremit `#B5432C`,
Outfit/Inter, "Bütün fırsatlar tek meydanda". C · Bilet: Ege turkuazı `#007C80` + mandalina `#FF8A3D`, Plus Jakarta Sans,
"Yola şeffaf çık". Uğur'un kararı: A + C.

### 8.1 Birleşik fikir

**İsimden gelen meydan, yolculuktan gelen bilet.** A'dan ad, amblem fikri, kiremit ve kelime markası alındı. C'den
Ege turkuazı (güven ve etkileşim), mandalina (sıcak vurgu), bilet koçanı motifi ve sloganın ikinci yarısı alındı.
Sıcak marka rengi ve sakin etkileşim rengi ayrıldı. Böylece kiremit hiçbir zaman hata kırmızısı gibi okunmaz,
turkuaz da fiyat ve eylemde güven verir.

### 8.2 Renk rolleri

| Rol                 | Renk                                            | Nerede                                                                                                  | Nerede **değil**                                  |
| ------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Birincil (marka)    | Kiremit `#B5432C` → `brand`                     | Logo/amblem, uygulama simgesi, açılış ekranı, e-posta başlığı, ekran içi marka işareti                  | Düğme, bağlantı, hata, fiyat, rozet               |
| İkincil (etkileşim) | Ege turkuazı; arayüz tonu `#006E73` → `primary` | Birincil düğme, bağlantı, seçili çip/sekme, odak halkası, bilgi notu kenarı                             | Fırsat rozeti, başarı bildirimi                   |
| Vurgu               | Mandalina `#FF8A3D` (token değil)               | İllüstrasyon, bilet koçanı delik çizgisi, boş durum görselleri, pazarlama; dolgu ise üstünde Gece metni | Metin rengi, uyarı, hata, fiyat, fırsat, aciliyet |
| Nötr — metin        | Gece `#1F2430` → `ink`; `#575563` → `inkMuted`  | Bütün metin                                                                                             | —                                                 |
| Nötr — zemin        | Krem `#FBF7F2`, kum `#F4EDE4`, beyaz            | Ekran zemini, ikincil alan, kart                                                                        | —                                                 |
| Nötr — çizgi        | `#E6DCCF` (kart), `#7C7269` (form)              | Kart kenarı, form alanı                                                                                 | —                                                 |

Ege turkuazının marka değeri `#007C80` beyazla 5,01:1 verir, sınıra çok yakın. Krem zeminde ve yumuşak tonlarda 4,5'in
altına iner. Arayüzde bu yüzden bir ton koyusu `#006E73` kullanılıyor (beyazda 6,04, krem zeminde 5,66, `primarySoft`
üstünde 5,19). `#007C80` logo ve pazarlama malzemesinde kalabilir.

### 8.3 Yazı tipi

| Kullanım                                 | Yazı tipi             | Lisans                    | Expo'da yükleme                                        |
| ---------------------------------------- | --------------------- | ------------------------- | ------------------------------------------------------ |
| Kelime markası, ekran ve kart başlıkları | **Outfit** 600/700    | SIL Open Font License 1.1 | `expo-font` + `@expo-google-fonts/outfit` (statik TTF) |
| Arayüz, gövde, tutarlar                  | **Inter** 400/600/700 | SIL Open Font License 1.1 | `expo-font` + `@expo-google-fonts/inter`               |
| Yedek (gerekirse tek aile)               | Plus Jakarta Sans     | SIL Open Font License 1.1 | `@expo-google-fonts/plus-jakarta-sans`                 |

Gerekçe:

- Outfit A yönünün kelime markasıyla uyumlu ve geometrik; başlıkta kişilik verir.
- Inter'in sabit genişlikli rakamları (`tnum`) "1.234.567,00 TL" biçimindeki tutarları hizalar. Ekran okunurluğu
  yüksek.
- C'nin Plus Jakarta Sans'ı yedekte. Tek aileye inmek gerekirse (paket boyutu) bu aile hem başlığı hem arayüzü taşır.

Notlar:

- OFL ticari kullanıma, uygulamaya gömmeye ve web'de sunmaya izin verir. Lisans metni uygulama içindeki "Lisanslar"
  sayfasına eklenmeli.
- Türkçe karakter kapsamı (İ/ı, ğ, ş, ç, ö, ü) Latin Extended kümesinde var. Tasarımcı "İ" noktası ve "ğ" çentiği
  için görsel kontrol yapmalı.
- Bu aşamada paket **eklenmedi**: uygulama sistem yazı tipiyle çalışıyor. Yükleme FG-21'de: `useFonts`, açılış
  ekranında bekleme, `allowFontScaling` korunur.

### 8.4 Ayrışma: marka renkleri ile durum renkleri

Durum renkleri marka renklerinden hem ton (hue) hem algısal farkla (CIE76 ΔE, ≥25 hedefi) ayrıldı. Rengin yanında
her zaman metin bulunur (WCAG 1.4.1), yani ayrışma ek bir güvencedir.

| Çift (token)         | ΔE (açık) | ΔE (koyu) |
| -------------------- | --------- | --------- |
| brand ↔ danger       | 35        | 34        |
| brand ↔ warningText  | 34        | 43        |
| brand ↔ deal         | 75        | 68        |
| primary ↔ deal       | 46        | 49        |
| primary ↔ danger     | 84        | 76        |
| accent ↔ warningSoft | 65        | 72        |
| accent ↔ danger      | 64        | 58        |
| accent ↔ brand       | 33        | 27        |
| deal ↔ success       | 0         | 0         |

- **Hata ↔ kiremit:** Eski hata kırmızısı `#B42318` kiremitle neredeyse aynıydı (ΔE 13). Hata rengi bu yüzden ahududu
  `#A8174F`'ye kaydırıldı (ΔE 35, ton farkı ~34°).
- **Fırsat ↔ turkuaz:** Eski fırsat yeşili `#0E6B47` turkuaza fazla yakındı (ΔE 26). Fırsat rengi zeytin yaprağı
  `#3D6B21` oldu (ΔE 46). Bu renk A'daki "Zeytin = doğrulama" fikrini taşır.
- **Uyarı ↔ mandalina:** Uyarı kehribar zemin + koyu kahve metin olarak kaldı. Mandalina hiçbir zaman uyarıda
  kullanılmaz; ikisi aynı ekranda bir arada görünmemeli.
- **Fırsatta indirim kırmızısı, turuncu "sıcak fırsat" etiketi yok.** Fırsat yalnız zeytin rozetle ve TL farkıyla
  gösterilir (yüzde yok).
- `deal` ve `success` aynı renk: ikisi de "doğrulanmış/kesin" anlamı taşıyor. Ayrı tutulmaları gerekirse tasarımcı
  aşamasında ayrıştırılır.

### 8.5 Logo kavramı (yalnız tarif; çizim profesyonel tasarımcının işi)

- **Amblem:** Üstten görülen bir meydan. Dört yöndeki yollar ortadaki daireye açılıyor (A). Amblemin dış biçimi
  yuvarlatılmış bir bilet koçanı: iki kısa kenarda yarım daire çentikler var (C). Ortadaki meydan dairesi mandalina
  (güneş/buluşma noktası), yollar ve koçan kiremit, negatif alan krem.
- **Kaçınılacak okumalar:** Önerilerde iki risk not edilmişti: artı/haç (sağlık, harita) ve kurdeleli hediye kutusu.
  Bunlardan kaçınmak için yollar eşit kalınlıkta dik bir artı oluşturmamalı. Meydana doğru genişleyen, açıları farklı
  yollar ya da dairenin çevresine açılan kapılar düşünülebilir.
- **Kelime markası:** Küçük harf, Outfit. "fırsat" ince, "meydanı" kalın; ad iki parçasıyla okunur. Renk Gece veya
  kiremit; koyu zeminde krem.
- **Uygulama simgesi:** Yalnız amblem, kiremit zemin üstünde krem ve mandalina. 16 px favicon'da çentikler
  kaybolabilir; küçük boy için sadeleştirilmiş sürüm gerekir.
- **Ürün içi tekrar:** Meydan dairesi yükleme göstergesinde ve "Doğrulanmış fırsat" rozetinde. Rozet zeytin rengini
  korur, logo rengini almaz.
- **Şu anki yer tutucu:** Kiremit kare içinde "F" (`src/components/brand.tsx`). Tasarımcı çizimi gelince SVG ile
  değişecek.

### 8.6 Slogan

| Kullanım                                 | Metin                                        |
| ---------------------------------------- | -------------------------------------------- |
| Ürün içi (`tr.brand.tagline`, uygulandı) | "Fırsatlar tek meydanda. Yola şeffaf çıkın." |
| Kısa (simge altı, sosyal medya profili)  | "Fırsatlar tek meydanda."                    |
| Kampanya/e-posta imzası                  | "Yola şeffaf çıkın."                         |

Gerekçe:

- A'nın "**Bütün** fırsatlar" ifadesi bir kesinlik iddiası. Mock dönemde de, gerçek sağlayıcılarla da "bütün"
  fırsatları kanıtlayamayız. Ticari reklam mevzuatı kanıtlanamayan mutlak iddiaları riskli görür. "Bütün" kelimesi bu
  yüzden çıkarıldı. Son karar hukuk görüşüyle verilmeli.
- C'nin "Yola şeffaf **çık**" ifadesi "sen" diliyle yazılmış. Metin rehberine göre "siz" diliyle "çıkın" oldu.
- İki cümle birlikte A'nın toplayıcı vaadini ve C'nin şeffaflık/yolculuk duygusunu taşıyor.

### 8.7 Öğe → kullanım yeri

| Öğe                     | Kullanıldığı yer                                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Kiremit (`brand`)       | Marka işareti (arama ekranı üstü), uygulama simgesi, açılış ekranı, e-posta başlık şeridi                                                 |
| Turkuaz (`primary`)     | Bütün düğmeler ve bağlantılar, seçili sekme/çip/segment, odak halkası, bilgi notu kenarı, vurgulanan "Yeni toplam" kartı                  |
| Mandalina               | Boş durum ve başarı illüstrasyonları, bilet koçanı delik çizgisi (teklif kartında yolculuk ile fiyat arası; tasarımcı sonrası), pazarlama |
| Zeytin (`deal/success`) | "Doğrulanmış fırsat" rozeti, referans farkı satırı, "Rezervasyonunuz kesinleşti" bildirimi                                                |
| Ahududu (`danger`)      | Alan hataları, hata özeti, başarısız ödeme/rezervasyon                                                                                    |
| Kehribar (`warning*`)   | Test sürümü bandı, sağlayıcı yanıt uyarısı                                                                                                |
| Krem/kum                | Ekran zemini, ikincil alanlar, iskelet                                                                                                    |
| Outfit                  | Kelime markası, ekran başlıkları (`display`, `title`)                                                                                     |
| Inter                   | Gövde, form, tutarlar (`price` dahil, sabit genişlikli rakam), sekme etiketleri                                                           |
| Bilet koçanı motifi     | Teklif kartı ayırıcısı, e-bilet/voucher PDF'i, rezervasyon özeti (FG-22, tasarımcı sonrası)                                               |
| Meydan dairesi          | Logo, yükleme göstergesi, doğrulanmış fırsat rozeti içi                                                                                   |

Tutar biçimi her yerde **"1.234.567,00 TL"** (Uğur kararı 21.12.2026; `src/lib/format.ts`, `METIN_REHBERI.md` §3).
"₺" simgesi kullanılmaz. Tutar başlıkları Inter'le ve sabit genişlikli rakamla yazılır.

### 8.8 Ekran görüntüleri

Yeni paletle mock web dışa aktarımı, 320 px ve masaüstü: `docs/ekran-goruntuleri/marka-320-*.png`,
`marka-masaustu-*.png` (arama, uçuş sonuçları, teklif detayı, yolcu formu hataları, fiyat değişti, ödeme, kesin
rezervasyon, hesap). Yazı tipi henüz sistem yazı tipi.

### 8.9 Kesinleşmeden önce

Bu yön kesinleşmeden ve dışarıya (mağaza, alan adı, reklam) çıkmadan önce aşağıdakiler yapılmalı. Hiçbiri agent işi
değil.

1. **TÜRKPATENT taraması:** "Fırsatmeydanı" adı, kelime markası ve amblem için benzer marka araştırması. Sınıf 35
   (reklam, çevrim içi pazar yeri) ve sınıf 39 (seyahat düzenleme, ulaştırma). Sonucu hukuk değerlendirir. Gerekirse
   başvuru yapılır.
2. **Alan adı kontrolü:** `firsatmeydani.com`, `.com.tr` ve Türkçe karakterli IDN sürümü (`fırsatmeydanı.com`) için
   müsaitlik. Sosyal medya kullanıcı adları da kontrol edilmeli. Alan adı alımı gerçek para gerektirir, Uğur onaylar.
3. **Tercih testi:** 5 saniye ve tercih testi (bkz. `KULLANILABILIRLIK_TESTI_PLANI.md` ek tur). Katılımcılara amblem,
   renk ve slogan gösterilir. "Ne iş yapan bir şirket?", "güvenilir mi?" ve "hata/indirim rengiyle karışıyor mu?"
   soruları sorulur. Katılımcı bulma Uğur'un onayıyla.
4. **Profesyonel tasarımcı:** Amblem ve kelime markası çizimi, son renk ayarı (kiremit/turkuaz/mandalina tonları; bu
   belgedeki kontrast tablosu yeniden hesaplanır), küçük boy sürümleri, marka kullanım kılavuzu. Bu belgedeki taslak
   bir brief olarak verilebilir.
5. **Yazı tipi lisans kaydı:** OFL metinlerinin uygulamaya eklenmesi (FG-21).

## 9. Logo v2 (karar: 3 · Kesişim, Uğur 21.12.2026)

Seçilen yön **Kesişim**. Uygulamada `LogoMark` / `HeaderBrand` (`apps/mobile/src/components/brand.tsx`), renkler `brand` #006E73, `brandSun` #F2C14E, `brandOverlap` #0B3F42; simge, Android uyarlanabilir simge ve favicon `apps/mobile/assets/images/`. Son çizim ve TÜRKPATENT taraması (özellikle iki örtüşen şeklin ayırt ediciliği) kesinleşmeden önce gerekli.

Kiremit bilet ve halka taslakları reddedildikten sonra sıfırdan üç yön hazırlandı. Önizleme
`docs/tasarim/logo-v2/index.html` dosyasında (ekran görüntüsü: `onizleme-masaustu.png`). SVG'ler
`logo-v2/<konsept>/amblem.svg` ve `yatay-kilit.svg` adlarıyla duruyor. Kelime markası Outfit (OFL 1.1) ile dizildi ve
yollara çevrildi.

1. **Yol (önerilen):** "fırsat" ince, "meydanı" kalın turkuaz. "y" kuyruğu düz bir yola dönüşüyor ve safran bir varış
   noktasında bitiyor. Simge: "f", yol ve nokta.
2. **Revak:** Bağlı "fm" monogramı. m'nin kemerleri meydanın revakları; ilk kemerde nane renkli bir kapı var.
3. **Kesişim:** Turkuaz kare (meydan) ile safran daire (yolculuk) örtüşüyor; kesişim alanı fırsat ve şeffaflığı anlatıyor.

Üçü de uygulamanın turkuazı `#006E73` ile uyumlu; token değişikliği gerekmiyor. Seçilen yön tasarımcı çizimi ve
TÜRKPATENT taramasından sonra uygulamaya alınacak (FG-23).
