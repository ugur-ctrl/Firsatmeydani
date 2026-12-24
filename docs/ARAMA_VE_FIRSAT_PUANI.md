# Arama, eşleştirme ve fırsat puanı (Aşama 2)

Sahip: backend-arama. Sözleşme: `packages/contracts/openapi.yaml` (v0.2.0). Tüm sağlayıcılar **mock**'tur.

## Modüller ve kod yerleşimi

| Modül              | Yer                                       | Sorumluluk                                                            |
| ------------------ | ----------------------------------------- | --------------------------------------------------------------------- |
| ProviderAdapters   | `apps/api/src/modules/provider-adapters/` | Adapter sözleşmesi, mock uçuş/otel adapter'ları, dayanıklılık katmanı |
| OfferNormalization | `apps/api/src/modules/normalization/`     | Kanonik şemaya çeviri, mock kur dönüşümü, eşleştirme, sıralama, stale |
| CanonicalCatalog   | `apps/api/src/modules/catalog/`           | Prisma (PostgreSQL) ve bellek içi depo; teklif, gözlem, fırsat kaydı  |
| DealScoring        | `apps/api/src/modules/deal-scoring/`      | 30 gün medyan referans, puan, etiket koşulları, vitrin                |
| Search             | `apps/api/src/modules/search/`            | İstek doğrulama, paralel arama, teklif detayı, reprice                |

## Adapter sözleşmesi

`ProviderAdapter` (`adapter.types.ts`): `searchFlights`, `searchHotels`, `reprice`, `hold`, `book`, `getBooking`, `cancel`, `getRules`, `health`.

- Her yöntem `AdapterResult<T>` döner: `{ kind: 'ok', value }` veya `{ kind: 'unsupported', capability, reason }`. Desteklenmeyen yetenek **istisna değildir**; çağıran dalı açıkça ele alır. `BaseAdapter` tüm yöntemleri varsayılan olarak `unsupported` döndürür.
- Geçici/altyapısal hatalar `ProviderError` (`TIMEOUT`, `UNAVAILABLE`, `RATE_LIMITED`, `CIRCUIT_OPEN`, `INVALID_RESPONSE`, `BAD_REQUEST`, `NOT_FOUND`, `ABORTED`) olarak fırlatılır.
- `book` bir `idempotencyKey` alır; aynı anahtarla tekrar çağrı aynı rezervasyonu döner. `CONFIRMED` yalnız `providerReference` (PNR/voucher) doluyken geçerlidir.

### Mock sağlayıcılar

| Kimlik        | Tür  | Para birimi             | Desteklenmeyen (bilinçli)              | Not                                          |
| ------------- | ---- | ----------------------- | -------------------------------------- | -------------------------------------------- |
| `mock-ucus-a` | uçuş | TRY                     | `searchHotels`                         | Tüm mock taşıyıcılar, hizmet bedeli 49,90 TL |
| `mock-ucus-b` | uçuş | iç hat TRY, dış hat EUR | `hold`, `getRules`, `searchHotels`     | "Bagajsız kampanya" varyantı (ayrı teklif)   |
| `mock-otel-a` | otel | TRY                     | `hold`, `searchFlights`                | Ücretsiz iptal: girişten 3 gün önce 23:59 TR |
| `mock-otel-b` | otel | EUR                     | `hold`, `book`, `getBooking`, `cancel` | Ücretsiz iptal: 7 gün önce (farklı koşul)    |

Veri deterministiktir (SHA-256 tabanlı tohumlu rastgelelik): aynı istek + aynı gün aynı sonucu verir. Taşıyıcılar (`0M` Mavi Martı, `0K` Kızılkanat, `0Y` Yakamoz) ve tesisler **kurgusaldır** ve adlarında "(Test)" geçer; yalnız havalimanı IATA kodları ve şehir adları gerçektir. Fiyat modeli: mesafe × tarife çarpanı × kalkışa kalan gün × takvim (haftanın günü, mevsim, bayram/yılbaşı yoğunluğu, kalkış saati; `demand-calendar.ts`) × gözlem günü gürültüsü × ara sıra kampanya (~%12 olasılıkla %30 indirim). Davranış profilleri (`MOCK_PROVIDER_PROFILE`): `fast` (gecikme/hata yok), `realistic` (varsayılan: 120–700 ms, %2 hata, %1 askı, %6 stale, reprice'ta %15 fiyat değişimi, %4 stok tükenmesi), `chaos`.

## Dayanıklılık (`resilience/`)

Her adapter `ResilientAdapter` ile sarılır: **rate limit** (token bucket, sağlayıcı başına 20 kapasite / 10 sn⁻¹) → **devre kesici** (art arda 5 hata → 30 sn açık, sonra tek deneme) → **retry + üstel backoff** (yalnız idempotent okumalarda: arama, reprice, getRules, getBooking, health; 1 ek deneme, 100–800 ms tam jitter) → **zaman aşımı** (`PROVIDER_TIMEOUT_MS`, varsayılan 2500 ms; AbortSignal ile iptal). `hold/book/cancel` asla otomatik tekrarlanmaz. Her çağrı için OpenTelemetry span'i açılır (`provider.<yetenek>`, `search.flights|hotels`); exporter Aşama 5'te eklenecek (yalnız `@opentelemetry/api` bağımlılığı var, SDK yokken no-op).

## Arama akışı

1. **Doğrulama (zod, Türkçe mesaj):** IATA kodu katalogda olmalı; kalkış ≠ varış; yetişkin 1–9, yetişkin + çocuk ≤ 9, **bebek ≤ yetişkin**; tarih Türkiye saatine göre bugün veya sonrası (uçuş ≤ 330, otel ≤ 365 gün); otelde çıkış > giriş, ≤ 30 gece, 0–1 yaş bebek ≤ yetişkin. İhlal → 422 `VALIDATION_ERROR` (`errors[].path/message`).
2. **Paralel, zaman aşımlı çağrı:** tüm yetkili sağlayıcılar aynı anda; bir sağlayıcının hatası sonucu bozmaz, `meta.providers[].status` (`OK|UNSUPPORTED|TIMEOUT|CIRCUIT_OPEN|RATE_LIMITED|ERROR`). Hepsi başarısızsa 503 `ALL_PROVIDERS_FAILED`.
3. **Normalizasyon:** kişi başı taban + vergi + **zorunlu ücretler** toplanır; `total = base + taxes + fees` (DB `CHECK` kısıtı da zorlar). Tutarlar kuruş tamsayı; kur dönüşümü BigInt ile, bileşen bazında, yarım-yukarı. Tutarsız teklif (bilinmeyen para birimi/havalimanı, kopuk segment, negatif süre, eşlenemeyen tesis) atlanır ve `invalidOfferCount`'a yazılır.
4. **Eşleştirme:** uçuşta `segmentler (uçuş no + kalkış anı) + kabin + tarife markası + bagaj (kayıtlı/kabin) + iade/değişiklik kesintisi`; otelde `tesis + oda tipi + pansiyon + iptal koşulu (tür, son an, kesinti) + tarihler + konaklayan bileşimi (yetişkin, bebek/çocuk/genç bantları)` → `canonicalKey`. Aynı anahtar = aynı ürün + aynı koşul → tek sonuç, en ucuzu ana teklif, diğerleri `alternatives`. Koşul farklıysa anahtar farklıdır; **asla birleştirilmez** (ör. B'nin bagajsız kampanyası, B otelinin 7 günlük iptal süresi).
5. **Sıralama:** `PRICE` (TRY toplam → daha esnek iade → daha çok bagaj → kalkış), `DURATION`, `DEPARTURE`; otelde tesisin en ucuz teklifi veya yıldız.
6. **Stale:** son doğrulaması `OFFER_MAX_AGE_SECONDS`'tan (900 sn) eski veya `expiresAt` geçmiş teklif aramada gizlenir (`hiddenStaleCount`). Detayda `stale: true` döner; satın alma öncesi `POST /offers/{id}/reprice` zorunludur.
7. **Kayıt:** taze teklifler `flight_offer` / `room_offer` tablolarına `source` ve `lastVerifiedAt` ile upsert edilir; fiyat gözlemleri `price_observation`'a yazılır (aynı anahtar + sağlayıcı + fiyat 15 dk içinde tekrar yazılmaz).

**Saat dilimi:** anlar UTC saklanır; yanıtta `*Local` alanları havalimanının yerel ofsetiyle (TR daima `+03:00`, ör. Berlin yaz/kış `+02:00/+01:00`). Uçuş arama tarihi kalkış havalimanının yerel günüdür (00:50 kalkış UTC'de önceki güne düşer ama aranan güne aittir). Gün sayımları Europe/Istanbul takvimine göredir.

**Para birimi:** görüntüleme TRY. Sağlayıcı EUR fiyatladıysa `price.providerPrice` orijinali, `price.fx` kullanılan **mock** kuru (`MOCK_FX_TABLE`, gerçek piyasa kuru değil) taşır.

## Fırsat puanı

Kaynak: `docs/kaynak/02_MIMARI_VE_ALGORITMALAR.md` (taslak parametreler, `deal-scoring.ts` içinde `DEAL_PARAMS`).

- **Kıyas birimi:** uçuşta 1 yetişkin toplamı (vergi + ücret dahil), otelde gecelik toplam; sağlayıcının para biriminde. Yolcu bileşimi farklı aramalar aynı birimle kıyaslanır.
- **Referans:** aynı `comparableKey` (= aynı koşullar), **aynı para birimi**, `available = true`, son 30 gün (şimdiki an hariç) gözlemlerinin **medyanı**; en az **10 gözlem** ve **5 farklı gün** (TR takvimi). Yoksa `status: CURRENT_OFFER`, `reference: null` — **eski fiyat uydurulmaz**.
- `discount = max(0, (ref − cur) / ref)` — tamsayı baz puan, aşağı yuvarlama (eşik yapay aşılmaz).
- `score = 100 · (0.55·min(discount/0.40, 1) + 0.20·availabilityConfidence + 0.15·priceFreshness + 0.10·policyQuality)`
  - availabilityConfidence: bilinmiyor 0,5; 0 → 0; 1–2 → 0,6; 3–4 → 0,8; ≥5 → 1
  - priceFreshness: ≤5 dk 1; 5–15 dk 1→0,5; 15–60 dk 0,5→0; sonrası 0
  - policyQuality: iade edilebilir 1; kısmi 0,6; iade edilemez 0,2
- **Etiket (`verifiedDeal: true`)** ancak hepsi doğruysa: discount ≥ %10, score ≥ 65, fiyat son 15 dk içinde teyitli, envanter > 0 (bilinmiyorsa etiket yok), referans kanıtı var. Kriterler `deal.criteria` içinde tek tek döner.
- **Kalibrasyon notu:** mevcut ağırlıklarla %10 indirim en fazla 58,75 puan verir; pratikte etiket için ≈%14,6+ indirim gerekir, yani `score ≥ 65` bağlayıcı eşiktir. Operasyon verisiyle ayarlanmalı (karar: ürün/Uğur).
- **Vitrin (`GET /v1/deals`):** yalnız son 15 dk'da teyitli, süresi dolmamış doğrulanmış fırsatlar; her kayıt referans fiyatı, yöntemi, kaynağı (`INTERNAL_PRICE_OBSERVATIONS`), gözlem sayısı/gün sayısı ve penceresini taşır. Fırsatın `expiresAt`'i min(teklif geçerliliği, teyit + 15 dk)'dır.

### Tohum verisi

`pnpm --filter @firsatmeydani/api db:seed`: IST–AYT, SAW–ADB, IST–ESB, IST–BER uçuşları (bugün+7…+20) ve AYT/IST otelleri için son 30 günün 15 gününde mock fiyat gözlemi üretir (~27 bin satır). Tohum satırları `offer_id IS NULL` ile ayrılır ve her çalıştırmada yeniden üretilir. **Gerçek piyasa verisi değildir.**

## Bilinen sınırlar

- Tek yön uçuş; gidiş-dönüş Aşama 3 ihtiyacına göre eklenecek (istemci iki arama yapabilir).
- Rate limit ve devre kesici süreç içidir; çok örnekli dağıtımda Redis tabanlı paylaşımlı durum gerekir.
- Gözlem tekilleştirme süreç içi önbellektir; manipülasyona karşı (ör. bot aramaları) Aşama 5'te hız sınırı/WAF gerekir.
- Fırsat vitrini yalnız aramalarla beslenir; periyodik yeniden doğrulama (BullMQ işi) eklenene kadar vitrin, son 15 dk'da arama yapılmış ürünlerle sınırlıdır.
- Otel tesis eşlemesi mock katalogdaki sağlayıcı kodu tablosuyla yapılır; gerçek sağlayıcıda tesis/oda eşleme (mapping) ayrı bir iş kalemidir.
- Kayıtlı teklifin TRY kırılımı okunurken güncel mock kurla yeniden hesaplanır; reprice daima yeni kurla normalleştirir.
