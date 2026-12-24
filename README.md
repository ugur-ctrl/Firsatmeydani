# Fırsatmeydanı

Türkiye odaklı uçak bileti + otel rezervasyon platformu. Fiyat avantajını **açıklanabilir** biçimde gösterir: gerçek müsaitlik, toplam maliyet şeffaflığı, fiyat geçmişi kanıtı, iptal koşulları.

> **Durum: Aşama 1–4 tamam; Aşama 5a (backoffice API, personel MFA, ayrı işçi süreci, telemetri, dağıtım runbook'u) tamam. Sırada Aşama 5b (backoffice arayüzü). Gerçek dağıtım yapılmadı.**
> Tüm sağlayıcılar **mock**, ödeme yalnız **sandbox**. Hiçbir gerçek tedarikçi, ödeme kuruluşu veya canlı anahtarla bağlantı yoktur.

📊 **[Durum panosu](https://claude.ai/artifact/F2HxaSEkGE3egZGdqaLk2R)**: agent'ların durumu, aşama ilerlemesi, testler ve karar bekleyen konular. Orkestratör her önemli adımda günceller. Sayfa yalnız paylaşılan kişilere açılır.

## Hızlı başlangıç

Gereksinimler: Node 22+, pnpm 10 (`corepack enable`), Docker.

```bash
cp .env.example .env
pnpm install
pnpm infra:up            # PostgreSQL 17 + Redis 7 (yalnız localhost)
set -a && . ./.env && set +a
pnpm --filter @firsatmeydani/api db:migrate   # Prisma migration'ları
pnpm --filter @firsatmeydani/api db:seed      # (isteğe bağlı) mock fiyat gözlemi tohumu
pnpm dev:api             # http://localhost:3000/v1/health/ready
```

API'yi de konteynerde çalıştırmak için: `docker compose --profile app up -d --build`.

## Komutlar

| Komut                             | Ne yapar                                                            |
| --------------------------------- | ------------------------------------------------------------------- |
| `pnpm lint` / `pnpm format:check` | ESLint + Prettier                                                   |
| `pnpm typecheck`                  | TypeScript tip kontrolü                                             |
| `pnpm test`                       | Birim + e2e (mock bağımlılık) + OpenAPI lint                        |
| `pnpm test:integration`           | Migration + gerçek PostgreSQL/Redis testleri (önce `pnpm infra:up`) |
| `pnpm openapi:lint`               | Sözleşme doğrulama (Redocly)                                        |
| `pnpm build`                      | Derleme (mobil web dışa aktarımı dahil: `apps/mobile/dist`)         |

## Arama ve sağlayıcılar

Tüm sağlayıcılar **mock**tur (`mock-ucus-a`, `mock-ucus-b`, `mock-otel-a`, `mock-otel-b`); kurgusal taşıyıcı/tesis adları "(Mock)" içerir, yanıtlarda `mock: true` bulunur.

| Uç                                  | Ne yapar                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| `POST /v1/search/flights`           | Tek yön uçuş arama: paralel + zaman aşımlı, eşleştirilmiş, TRY, vergiler dahil |
| `POST /v1/search/hotels`            | Otel arama: tesis bazında, oda + pansiyon + iptal koşuluna göre ayrı teklifler |
| `GET /v1/offers/{offerId}`          | Teklif detayı, kurallar, `stale` bayrağı                                       |
| `POST /v1/offers/{offerId}/reprice` | Sağlayıcıda yeniden fiyatlama: `CONFIRMED` / `PRICE_CHANGED` / `SOLD_OUT`      |
| `GET /v1/deals`                     | Doğrulanmış fırsat vitrini (30 gün medyan referans, kanıtıyla)                 |
| `GET /v1/providers/health`          | Sağlayıcı sağlığı, devre kesici durumu, desteklenen/desteklenmeyen yetenekler  |

```bash
curl -s localhost:3000/v1/search/flights -H 'content-type: application/json' \
  -d '{"origin":"IST","destination":"AYT","departureDate":"2027-01-15","passengers":{"adults":2,"children":1,"infants":1}}'
```

Fırsat etiketi yalnız `deal.verifiedDeal == true` iken gösterilir; referans yoksa "Güncel teklif" döner, eski fiyat uydurulmaz. Ayrıntılar: [docs/ARAMA_VE_FIRSAT_PUANI.md](docs/ARAMA_VE_FIRSAT_PUANI.md). Ayarlar: `MOCK_PROVIDER_PROFILE` (`fast`/`realistic`/`chaos`), `PROVIDER_TIMEOUT_MS`, `OFFER_MAX_AGE_SECONDS`.

## Rezervasyon ve ödeme

Ödeme yalnız **sandbox**tır: gerçek kart verisi alınmaz, gerçek para hareketi yoktur, e-postalar yalnız kayıt (`mock: true`) olarak tutulur.

| Uç                                                                      | Ne yapar                                                                                          |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `POST /v1/auth/register` · `login` · `refresh` · `logout`, `GET /v1/me` | Hesap; 15 dk JWT + rotasyonlu yenileme jetonu                                                     |
| `POST /v1/bookings` (`Idempotency-Key`)                                 | Teklif + yolcu/misafir → yeniden fiyatlama → `AWAITING_PAYMENT` veya `PRICE_CHANGED` (misafir de) |
| `POST /v1/bookings/{id}/accept-price`                                   | Değişen fiyatı açıkça onayla                                                                      |
| `POST /v1/bookings/{id}/payment-session`                                | Sandbox ödeme sayfası adresi (`checkoutUrl`); fiyat 15 dk'dan eskiyse önce yeniden fiyatlar       |
| `GET /v1/bookings/{id}`, `GET /v1/me/bookings`                          | Durum + zaman çizelgesi; `isConfirmed` yalnız PNR/voucher varken `true`                           |
| `GET /v1/bookings/{id}/cancellation-quote`                              | İptal edilirse tahmini iade ve koşul (talep oluşturmaz)                                           |
| `POST`·`GET /v1/bookings/{id}/cancellation-requests`                    | İptal (iade tahmini) veya değişiklik talebi; talep listesi                                        |
| `POST /v1/webhooks/payments/sandbox`                                    | HMAC imzalı sandbox ödeme olayları                                                                |
| `GET /v1/me/notifications`                                              | Mock e-posta kayıtları                                                                            |

Akış: reprice → (fiyat onayı) → provizyon veya tahsilat → sağlayıcı kesin onayı (PNR) → tahsilat → e-bilet. Başarısız
rezervasyonda ödeme otomatik iptal/iade edilir; sonucu belirsiz adımlar otomatik tekrarlanmaz, manuel incelemeye düşer.
Ayrıntılar: [docs/REZERVASYON_DURUM_MAKINESI.md](docs/REZERVASYON_DURUM_MAKINESI.md); deneme adımları: [RUNBOOK](docs/RUNBOOK_YEREL.md#sandbox-ödeme-denemesi).

### Backoffice API (Aşama 5a)

`/v1/admin/*`: rezervasyon arama/detay, manuel inceleme ve gerekçeli personel çözümü, dört göz iade onayı, talep
kararları, sağlayıcı durumu, mutabakat raporu, değiştirilemez denetim kaydı. Yalnız personel rolleri ve TOTP ile
doğrulanmış oturum (`/v1/auth/mfa/*`). Rol × uç: [docs/YETKI_MATRISI.md](docs/YETKI_MATRISI.md). Saga işleri ayrı
süreçte çalışabilir: `pnpm --filter @firsatmeydani/api worker` (`RUN_WORKERS_IN_API=false`).

## Mobil ve web uygulama

`apps/mobile`: Expo SDK 58 + Expo Router + react-native-web. Aynı koddan iOS, Android ve responsive web çıkar. Arayüz Türkçe, tutarlar TRY'dir. Uygulamada **kart alanı yoktur**; ödeme barındırılan (sandbox) sayfada yapılır.

```bash
cp apps/mobile/.env.example apps/mobile/.env   # EXPO_PUBLIC_API_URL, EXPO_PUBLIC_BOOKING_API
pnpm dev:api                                   # arama/teklif/fırsat verisi gerçek API'den
pnpm --filter @firsatmeydani/mobile web        # Expo geliştirme sunucusu (web, :8091)
pnpm --filter @firsatmeydani/mobile build      # statik web paketi → apps/mobile/dist
pnpm --filter @firsatmeydani/mobile serve:web  # dist'i http://localhost:8091'de sunar
pnpm --filter @firsatmeydani/mobile test       # bileşen + birim testleri
pnpm --filter @firsatmeydani/mobile e2e        # Playwright akışı, mock kip (yerel; bkz. docs/EKRAN_AKISI.md)
pnpm --filter @firsatmeydani/mobile e2e:live   # aynı akış live kipte (paket EXPO_PUBLIC_BOOKING_API=live ile)
pnpm --filter @firsatmeydani/mobile e2e:backoffice  # personel paneli: MFA, manuel çözüm, dört göz iade (kök .env yüklü)
```

- **Personel paneli:** aynı uygulamada `/personel` (Hesap sekmesi → "Personel girişi"). Hesap `staff:create` ile açılır, ilk girişte TOTP kurulur. Personel jetonu yalnız bellekte tutulur. Ayrıntı: [docs/EKRAN_AKISI.md](docs/EKRAN_AKISI.md#personel-paneli-aşama-5b).

- **Mock/live anahtarı:** `EXPO_PUBLIC_BOOKING_API=mock` (varsayılan) kimlik, rezervasyon ve ödeme uçlarını sözleşmeye birebir uyan cihaz içi mock katmandan alır. `live` aynı uçları gerçek API'den çağırır; ödeme API'nin sandbox checkout sayfasında yapılır (API `.env`'inde `PAYMENT_RETURN_URL_ALLOWLIST` web kökenini içermeli). Arama, teklif, reprice ve fırsatlar her iki modda gerçek API'den gelir.
- **İstemci:** `packages/api-client` (openapi-typescript + openapi-fetch). Tipler `pnpm --filter @firsatmeydani/api-client generate` ile sözleşmeden üretilir; CI tiplerin güncel olduğunu denetler. Mutasyonlarda `Idempotency-Key` üretilir ve yeniden denemede aynı anahtar kullanılır.
- Expo CLI bu ortamda `EXPO_OFFLINE=1` ile çalışır (betiklerde tanımlı). Expo hesabı, EAS build ve mağaza yayını yoktur.
- Ekran akışı, kurallar ve erişilebilirlik: [docs/EKRAN_AKISI.md](docs/EKRAN_AKISI.md). Ekran görüntüleri: `docs/ekran-goruntuleri/`.

## Dizin yapısı

```
.claude/agents/        7 agent: orkestrator, backend-arama, backend-rezervasyon, frontend-mobil, hukuk-arastirma, tursab-arastirma, tasarim-ux
apps/api/              NestJS API (modüler monolit); prisma/ şema + migration + seed, src/modules/ alan modülleri
apps/mobile/           Expo / React Native + web uygulaması (Expo Router; metinler src/i18n/tr.ts, token'lar src/theme/tokens.ts)
packages/api-client/   Sözleşmeden üretilen tipli istemci (idempotency + yeniden deneme)
packages/contracts/    OpenAPI şeması — backend ↔ frontend tek sözleşme
docs/kaynak/           Ürün, mimari ve başlangıç dokümanları (01–03)
docs/gorevler/         Agent görev tanımları
docs/                  Mimari özet, runbook, güvenlik, araştırma notları (arastirma/), ekran görüntüleri
.github/workflows/     CI: kalite, entegrasyon, güvenlik
docker-compose.yml     Yerel altyapı
```

## Dokümanlar

- [Durum panosu](https://claude.ai/artifact/F2HxaSEkGE3egZGdqaLk2R) (claude.ai)
- [Mimari özet, açık kararlar, uygulama planı](docs/MIMARI_OZET.md)
- [Yerel çalıştırma runbook'u](docs/RUNBOOK_YEREL.md)
- [Arama, eşleştirme ve fırsat puanı](docs/ARAMA_VE_FIRSAT_PUANI.md)
- [Rezervasyon durum makinesi ve saga](docs/REZERVASYON_DURUM_MAKINESI.md)
- [Ekran akışı (mobil/web)](docs/EKRAN_AKISI.md)
- [Güvenlik kontrolleri](docs/GUVENLIK.md)
- [Yetki matrisi (backoffice)](docs/YETKI_MATRISI.md)
- [Dağıtım runbook'u (hedef mimari, canlıya geçiş listesi — yalnız belge)](docs/RUNBOOK_DAGITIM.md)
- [ADR-0001: Monorepo ve araç seçimi](docs/adr/0001-monorepo-ve-araclar.md)
