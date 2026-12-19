# Kullanılabilirlik testi planı (taslak)

Durum: **Uğur'un onayını bekliyor.** Bu plan hazırlanırken hiçbir gerçek kullanıcıyla iletişime geçilmedi. İşe alım,
onam formu, teşvik ve kayıt saklama kararları Uğur'a aittir. Kişisel veri işlendiği için onam metni ve aydınlatma
**hukukla netleşecek**.

## 1. Amaç ve araştırma soruları

1. Kullanıcılar toplam fiyatı, kırılımı ve iade/iptal koşulunu **ödeme öncesinde** doğru anlıyor mu?
2. "Doğrulanmış fırsat" ve "Son 30 günün referans fiyatından X TL düşük" ifadesini nasıl yorumluyorlar? İndirim
   kampanyası mı sanıyorlar, referansın kaynağını fark ediyorlar mı?
3. Fiyat değişikliği (PRICE_CHANGED) ekranında doğru kararı verip ne olacağını öngörebiliyorlar mı?
4. "Provizyon alındı / sağlayıcı onayı bekleniyor / kesinleşti" ayrımını anlıyorlar mı? Rezervasyonun ne zaman kesin
   olduğunu söyleyebiliyorlar mı?
5. Yolcu formunu ilk denemede hatasız ya da hatayı kendi başına düzelterek tamamlayabiliyorlar mı?
6. Test sürümü bildirimi güveni nasıl etkiliyor? (Gerçek ürün kararı için değil, test oturumunun geçerliliği için.)

## 2. Biçim

- **Yöntem:** Moderatörlü, görev tabanlı, sesli düşünme. Oturum 45 dakika (5 giriş, 30 görev, 10 kapanış).
- **Ortam:** Uzaktan ekran paylaşımı (web, 320–414 px mobil görünüm) ya da yüz yüze, katılımcının kendi telefonunda
  Expo web/geliştirme yapısı. Mock sağlayıcılar, sandbox ödeme. **Gerçek kart ya da kişisel kimlik bilgisi
  istenmez.** Katılımcıya kurgusal bir yolcu kimliği verilir (ör. "Deniz Kaya, 12.04.1988, deniz@example.com").
- **Tur sayısı:** 1. tur 5–6 katılımcı. Bulgular düzeltildikten sonra 2. tur 5 katılımcı.
- **Erişilebilirlik alt turu:** Ekran okuyucu kullanan 2 katılımcı (VoiceOver veya TalkBack) ve büyük yazı boyutu
  kullanan 1 katılımcı. Bu tur FG-01, FG-02, FG-03 ve FG-08 kapandıktan sonra yapılmalı. Aksi halde bilinen sorunları
  yeniden ölçmüş oluruz.
- **Senaryo ayarı:** Geliştirici ekranından "Fiyat değişir" senaryosu seçilir. Sandbox sayfasında moderatör sonucu
  söyler (bkz. görevler).

## 3. Katılımcı profili

| Ölçüt             | Hedef                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| Yaş               | 18–65; en az 2 kişi 45 yaş üstü                                                                                 |
| Seyahat sıklığı   | Son 12 ayda en az 1 kez internetten uçak bileti veya otel almış                                                 |
| Cihaz             | Çoğunluk akıllı telefon; en az 1 kişi küçük ekranlı (≤360 px genişlik) Android                                  |
| Dijital yetkinlik | Karışık: en az 2 kişi "nadiren online alışveriş yapan"                                                          |
| Coğrafya/dil      | Türkiye'de yaşayan, Türkçe ana dil                                                                              |
| Hariç             | Seyahat acentesi, havayolu veya OTA çalışanları; UX/yazılım meslekten olanlar; Fırsatmeydanı ekibi ve yakınları |
| Erişilebilirlik   | Alt tur: 2 ekran okuyucu kullanıcısı, 1 büyük yazı/büyüteç kullanıcısı                                          |

Tarama soruları (örnek): son 12 ayda online seyahat alımı (evet/hayır, kaç kez), kullanılan cihaz, iş sektörü,
yardımcı teknoloji kullanımı. Hangi siteyi kullandıkları sorulmaz; rakip karşılaştırması bu testin konusu değil.

## 4. Görevler

Görevler hedef olarak verilir. Düğme adları ve ekran adları söylenmez.

| #   | Görev (katılımcıya okunan)                                                                                                                      | Ölçülen                                          | Başarı ölçütü                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| G1  | "Gelecek hafta sonu İstanbul'dan Antalya'ya tek kişilik, tek yön bir uçuş bulun."                                                               | Süre, hatalı dokunma, tarih seçimi               | ≤2 dk içinde sonuç listesine ulaşma; yardım yok                                                                       |
| G2  | "Kayıtlı bagajı olan en ucuz uçuşu seçin. Bu uçuş için toplam ne ödersiniz, bunun ne kadarı vergi?"                                             | Filtre kullanımı, toplam/kırılım okuması         | Toplamı ve vergiyi doğru söyleme (±0 TL); bagaj koşulunu doğru söyleme                                                |
| G3  | "Bu bileti alırsanız ve sonra gidemezseniz paranızı geri alabilir misiniz?"                                                                     | İade/iptal koşulunun bulunması ve yorumu         | Koşulu doğru ifade etme ("iade edilemez" / "%x kesinti")                                                              |
| G4  | "Fırsatlar bölümüne bakın. Bu fırsatın ne kadar avantajlı olduğunu ve bunu neye göre söylediğimizi anlatın."                                    | Referans fiyatın anlaşılması                     | "Son 30 günün bizim gözlemlediğimiz fiyatlarına göre X TL düşük" anlamını kendi sözleriyle verme; "%x indirim" dememe |
| G5  | "Seçtiğiniz uçuşa size verilen kimlik bilgileriyle yolcu bilgilerini girip ödemeye kadar ilerleyin."                                            | Form hataları, kurtarma süresi                   | Formu tamamlama; hata olursa ≤1 dk içinde kendi başına düzeltme                                                       |
| G6  | (Fiyat değişti ekranı çıkar.) "Ne oldu? Ne yapacaksınız?" Önce kararı, sonra "onaylamazsanız ne olur?" sorusunu yanıtlar.                       | Anlama, karar, sonuç öngörüsü                    | Eski/yeni toplamı ve farkı doğru söyleme; reddetmenin rezervasyonu iptal etmediğini anlama                            |
| G7  | "Ödemeyi tamamlayın." (Sandbox sayfasında moderatör: "Ödeme başarılı, sağlayıcı onayı gecikir" seçeneğini seçin.)                               | Durum ekranının yorumu                           | "Rezervasyonum şu an kesin mi?" sorusuna "Hayır, onay bekleniyor" deme; paranın tahsil edilmediğini anlama            |
| G8  | (Durum "kesinleşti"ye geçince.) "Havayolunda check-in yaparken hangi kodu kullanırsınız? Bu rezervasyonu iptal etmek isterseniz ne yaparsınız?" | PNR ile işlem no ayrımı, iptal yolunun bulunması | Rezervasyon kodunu (PNR) gösterme (işlem no'yu değil); iptal talebine ≤1 dk'da ulaşma; "talep = iptal değil" anlama   |
| G9  | (İsteğe bağlı, otel.) "Antalya'da 2 yetişkin ve 7 yaşında bir çocuk için 3 gecelik, ücretsiz iptalli bir otel bulun."                           | Çocuk yaşı girişi, iptal filtresi                | Ücretsiz iptal son tarihini doğru söyleme                                                                             |

## 5. Ölçümler ve başarı ölçütleri

| Ölçüm                   | Yöntem                                                              | Hedef (1. tur)                                            |
| ----------------------- | ------------------------------------------------------------------- | --------------------------------------------------------- |
| Görev başarısı          | Yardımsız / yardımla / başarısız                                    | Her görevde ≥%80 yardımsız                                |
| Kritik anlama hataları  | G4'te "indirim yüzdesi", G7'de "kesin sandım" demesi                | **0** (tek bir örnek bile tasarım değişikliği gerektirir) |
| Görev süresi            | Ekran kaydı zaman damgası                                           | G1 ≤2 dk, G5 ≤4 dk                                        |
| Hata ve kurtarma        | Gözlem notu                                                         | Form hatalarının ≥%90'ı yardımsız düzeltilir              |
| Algılanan zorluk        | Her görevden sonra tek soru (SEQ, 1–7)                              | Ortalama ≥5,5                                             |
| Genel kullanılabilirlik | Oturum sonunda SUS (Türkçe uyarlama)                                | ≥75                                                       |
| Güven                   | "Bu ekranda gördüğünüz fiyata ne kadar güvenirsiniz?" (1–7) + neden | Nitel; tekrarlayan güvensizlik nedenleri listelenir       |

## 6. Görüşme rehberi (moderatör metni)

**Giriş (5 dk)**

> "Bugün yaptığımız şey sizi değil uygulamayı test etmek; yanlış cevap yok. Bu bir test sürümü: gördüğünüz uçuşlar ve
> oteller kurgusal, gerçek para ödenmeyecek, kendi bilgilerinizi girmeyeceksiniz; size kurgusal bir yolcu kimliği
> vereceğim. Lütfen düşündüklerinizi sesli söyleyin. Takıldığınızda ben hemen yardım etmeyeceğim, çünkü nerede
> takıldığınızı görmek istiyoruz; ama istediğiniz an durabilirsiniz. Ekranı ve sesi kaydetmek için izninizi alabilir
> miyim?" (Onam formu: **hukukla netleşecek**.)

Isınma soruları:

- "En son internetten uçak bileti ya da otel aldığınızda nasıl bir süreçti? Sizi en çok ne tedirgin etti?"
- "Bir fiyatın 'gerçekten iyi' olduğuna nasıl karar verirsiniz?"

**Görevler sırasında (30 dk)**

- Nötr sondalar: "Şu an ne düşünüyorsunuz?", "Burada ne bekliyordunuz?", "Bu ifade size ne anlatıyor?"
- Yönlendirici sorular sorulmaz ("Şu düğmeyi gördünüz mü?" gibi). Katılımcı 2 dakikadan uzun takılırsa ipucu
  verilir ve görev "yardımla" olarak işaretlenir.
- G4'ten sonra: "‘Referans fiyat’ sizce nereden geliyor? Bu bilgiye güvenir misiniz?"
- G6'dan sonra: "Fiyat neden değişmiş olabilir? Bu durumda bir sitenin nasıl davranmasını beklersiniz?"
- G7'den sonra: "Kartınızdan para çekildi mi? Rezervasyonunuz kesin mi? Nereden anladınız?"

**Kapanış (10 dk)**

- SUS anketi.
- "Uygulamada en çok güven veren ve en çok tedirgin eden şey neydi?"
- "Bir arkadaşınıza bu uygulamayı anlatsanız ne derdiniz?"
- "Test sürümü uyarısı deneyiminizi nasıl etkiledi?"
- Teşekkür. Teşvik: **Uğur karar verecek.**

## 7. Analiz ve raporlama

- Her oturumdan sonra 15 dk not birleştirme. Bulgular `UX-xx` biçiminde, önem derecesi ve kanıt (zaman damgası,
  alıntı) ile yazılır.
- Çıktı: `docs/tasarim/KULLANILABILIRLIK_TESTI_SONUCLARI.md`. Katılımcılar yalnız kodla anılır (K1, K2…). Ad, iletişim
  bilgisi ve kayıtlar depoya konmaz.
- Kayıtların saklama süresi ve silinmesi: **hukukla netleşecek** (KVKK).

## 8. Uğur'un onaylaması gerekenler

1. Planın kendisi ve test zamanı (FG-01/02/03/08 sonrası önerilir).
2. Katılımcı bulma kanalı ve teşvik (tutar, biçim).
3. Onam formu ve kayıt/saklama politikası (hukuk).
4. Erişilebilirlik alt turu için katılımcı bulma (ör. ilgili derneklerle iş birliği). İletişimi Uğur ya da onun
   yetkilendirdiği kişi kurar.
