# Fırsatmeydanı

Türkiye odaklı uçak bileti + otel rezervasyon platformu. Fiyat avantajını **açıklanabilir** biçimde gösterir: gerçek müsaitlik, toplam maliyet şeffaflığı, fiyat geçmişi kanıtı, iptal koşulları.

> **Durum: Aşama 2 ve 4 / 5 tamam — arama, mock sağlayıcılar, fırsat puanı; rezervasyon, sandbox ödeme, kimlik. Aşama 3 (mobil/web) sürüyor.**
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
| `pnpm build`                      | Derleme                                                             |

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
| `POST /v1/bookings/{id}/cancellation-requests`                          | İptal (iade tahmini) veya değişiklik talebi                                                       |
| `POST /v1/webhooks/payments/sandbox`                                    | HMAC imzalı sandbox ödeme olayları                                                                |
| `GET /v1/me/notifications`                                              | Mock e-posta kayıtları                                                                            |

Akış: reprice → (fiyat onayı) → provizyon veya tahsilat → sağlayıcı kesin onayı (PNR) → tahsilat → e-bilet. Başarısız
rezervasyonda ödeme otomatik iptal/iade edilir; sonucu belirsiz adımlar otomatik tekrarlanmaz, manuel incelemeye düşer.
Ayrıntılar: [docs/REZERVASYON_DURUM_MAKINESI.md](docs/REZERVASYON_DURUM_MAKINESI.md); deneme adımları: [RUNBOOK](docs/RUNBOOK_YEREL.md#sandbox-ödeme-denemesi).

## Dizin yapısı

```
.claude/agents/        6 agent: orkestrator, backend-arama, backend-rezervasyon, frontend-mobil, hukuk-arastirma, tasarim-ux
apps/api/              NestJS API (modüler monolit); prisma/ şema + migration + seed, src/modules/ alan modülleri
apps/mobile/           Expo / React Native uygulaması (Aşama 3'te kurulacak)
packages/contracts/    OpenAPI şeması — backend ↔ frontend tek sözleşme
docs/kaynak/           Ürün, mimari ve başlangıç dokümanları (01–03)
docs/gorevler/         Agent görev tanımları
docs/                  Mimari özet, açık kararlar, runbook, güvenlik notları
.github/workflows/     CI: kalite, entegrasyon, güvenlik
docker-compose.yml     Yerel altyapı
```

## Dokümanlar

- [Durum panosu](https://claude.ai/artifact/F2HxaSEkGE3egZGdqaLk2R) (claude.ai)
- [Mimari özet, açık kararlar, uygulama planı](docs/MIMARI_OZET.md)
- [Yerel çalıştırma runbook'u](docs/RUNBOOK_YEREL.md)
- [Arama, eşleştirme ve fırsat puanı](docs/ARAMA_VE_FIRSAT_PUANI.md)
- [Rezervasyon durum makinesi ve saga](docs/REZERVASYON_DURUM_MAKINESI.md)
- [Güvenlik kontrolleri](docs/GUVENLIK.md)
- [ADR-0001: Monorepo ve araç seçimi](docs/adr/0001-monorepo-ve-araclar.md)
