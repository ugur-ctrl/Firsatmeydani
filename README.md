# Fırsatmeydanı

Türkiye odaklı uçak bileti + otel rezervasyon platformu. Fiyat avantajını **açıklanabilir** biçimde gösterir: gerçek müsaitlik, toplam maliyet şeffaflığı, fiyat geçmişi kanıtı, iptal koşulları.

> **Durum: Aşama 3 / 5 — Expo mobil + web uygulaması (arama, teklif, rezervasyon akışı; rezervasyon/ödeme varsayılan olarak cihaz içi mock).**
> Tüm sağlayıcılar **mock**, ödeme yalnız **sandbox**. Hiçbir gerçek tedarikçi, ödeme kuruluşu veya canlı anahtarla bağlantı yoktur.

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

## Mobil ve web uygulama

`apps/mobile`: Expo SDK 58 + Expo Router + react-native-web. Aynı koddan iOS, Android ve responsive web çıkar. Arayüz Türkçe, tutarlar TRY'dir. Uygulamada **kart alanı yoktur**; ödeme barındırılan (sandbox) sayfada yapılır.

```bash
cp apps/mobile/.env.example apps/mobile/.env   # EXPO_PUBLIC_API_URL, EXPO_PUBLIC_BOOKING_API
pnpm dev:api                                   # arama/teklif/fırsat verisi gerçek API'den
pnpm --filter @firsatmeydani/mobile web        # Expo geliştirme sunucusu (web, :8091)
pnpm --filter @firsatmeydani/mobile build      # statik web paketi → apps/mobile/dist
pnpm --filter @firsatmeydani/mobile serve:web  # dist'i http://localhost:8091'de sunar
pnpm --filter @firsatmeydani/mobile test       # bileşen + birim testleri
pnpm --filter @firsatmeydani/mobile e2e        # Playwright akışı (yerel; bkz. docs/EKRAN_AKISI.md)
```

- **Mock/live anahtarı:** `EXPO_PUBLIC_BOOKING_API=mock` (varsayılan) kimlik, rezervasyon ve ödeme uçlarını sözleşmeye birebir uyan cihaz içi mock katmandan alır. `live` aynı uçları gerçek API'den çağırır. Arama, teklif, reprice ve fırsatlar her iki modda gerçek API'den gelir.
- **İstemci:** `packages/api-client` (openapi-typescript + openapi-fetch). Tipler `pnpm --filter @firsatmeydani/api-client generate` ile sözleşmeden üretilir; CI tiplerin güncel olduğunu denetler. Mutasyonlarda `Idempotency-Key` üretilir ve yeniden denemede aynı anahtar kullanılır.
- Expo CLI bu ortamda `EXPO_OFFLINE=1` ile çalışır (betiklerde tanımlı). Expo hesabı, EAS build ve mağaza yayını yoktur.
- Ekran akışı, kurallar ve erişilebilirlik: [docs/EKRAN_AKISI.md](docs/EKRAN_AKISI.md). Ekran görüntüleri: `docs/ekran-goruntuleri/`.

## Dizin yapısı

```
.claude/agents/        5 agent: orkestrator, backend-arama, backend-rezervasyon, frontend-mobil, hukuk-arastirma
apps/api/              NestJS API (modüler monolit); prisma/ şema + migration + seed, src/modules/ alan modülleri
apps/mobile/           Expo / React Native + web uygulaması (Expo Router; metinler src/i18n/tr.ts, token'lar src/theme/tokens.ts)
packages/api-client/   Sözleşmeden üretilen tipli istemci (idempotency + yeniden deneme)
packages/contracts/    OpenAPI şeması — backend ↔ frontend tek sözleşme
docs/kaynak/           Ürün, mimari ve başlangıç dokümanları (01–03)
docs/gorevler/         Agent görev tanımları
docs/                  Mimari özet, açık kararlar, runbook, güvenlik notları
.github/workflows/     CI: kalite, entegrasyon, güvenlik
docker-compose.yml     Yerel altyapı
```

## Dokümanlar

- [Mimari özet, açık kararlar, uygulama planı](docs/MIMARI_OZET.md)
- [Yerel çalıştırma runbook'u](docs/RUNBOOK_YEREL.md)
- [Arama, eşleştirme ve fırsat puanı](docs/ARAMA_VE_FIRSAT_PUANI.md)
- [Ekran akışı (mobil/web)](docs/EKRAN_AKISI.md)
- [Güvenlik kontrolleri](docs/GUVENLIK.md)
- [ADR-0001: Monorepo ve araç seçimi](docs/adr/0001-monorepo-ve-araclar.md)
