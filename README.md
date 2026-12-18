# Fırsatmeydanı

Türkiye odaklı uçak bileti + otel rezervasyon platformu. Fiyat avantajını **açıklanabilir** biçimde gösterir: gerçek müsaitlik, toplam maliyet şeffaflığı, fiyat geçmişi kanıtı, iptal koşulları.

> **Durum: Aşama 1 / 5 — altyapı iskeleti.**
> Tüm sağlayıcılar **mock**, ödeme yalnız **sandbox**. Hiçbir gerçek tedarikçi, ödeme kuruluşu veya canlı anahtarla bağlantı yoktur.

## Hızlı başlangıç

Gereksinimler: Node 22+, pnpm 10 (`corepack enable`), Docker.

```bash
cp .env.example .env
pnpm install
pnpm infra:up            # PostgreSQL 17 + Redis 7 (yalnız localhost)
pnpm dev:api             # http://localhost:3000/v1/health/ready
```

API'yi de konteynerde çalıştırmak için: `docker compose --profile app up -d --build`.

## Komutlar

| Komut                             | Ne yapar                                             |
| --------------------------------- | ---------------------------------------------------- |
| `pnpm lint` / `pnpm format:check` | ESLint + Prettier                                    |
| `pnpm typecheck`                  | TypeScript tip kontrolü                              |
| `pnpm test`                       | Birim + e2e (mock bağımlılık) + OpenAPI lint         |
| `pnpm test:integration`           | Gerçek PostgreSQL + Redis ile (önce `pnpm infra:up`) |
| `pnpm openapi:lint`               | Sözleşme doğrulama (Redocly)                         |
| `pnpm build`                      | Derleme                                              |

## Dizin yapısı

```
.claude/agents/        5 agent: orkestrator, backend-arama, backend-rezervasyon, frontend-mobil, hukuk-arastirma
apps/api/              NestJS API (modüler monolit)
apps/mobile/           Expo / React Native uygulaması (Aşama 3'te kurulacak)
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
- [Aşama 1 güvenlik kontrolleri](docs/GUVENLIK.md)
- [ADR-0001: Monorepo ve araç seçimi](docs/adr/0001-monorepo-ve-araclar.md)
