# Yerel çalıştırma runbook'u

Bu doküman **yalnız yerel geliştirme** içindir. Üretim dağıtımı Aşama 5'te ayrı runbook ile ve Uğur'un onayıyla yapılır.

## İlk kurulum

1. `cp .env.example .env` — değerler yalnız geliştirme içindir, gerçek parola kullanma.
2. `corepack enable && pnpm install`
3. `pnpm infra:up` → `docker compose ps` ile `postgres` ve `redis` **healthy** olmalı.
4. `set -a && . ./.env && set +a && pnpm --filter @firsatmeydani/api db:migrate` — Prisma migration'ları (Prisma 7 `.env`'i kendisi okumaz).
5. (İsteğe bağlı) `pnpm --filter @firsatmeydani/api db:seed` — mock fiyat gözlemi tohumu; fırsat vitrini için gerekir.
6. `pnpm dev:api` → `curl localhost:3000/v1/health/ready` 200 ve `"status":"ok"` dönmeli.
7. `curl localhost:3000/v1/providers/health` → 4 mock sağlayıcı `up`.

## Sağlık uç noktaları

| Uç                     | Anlam                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------- |
| `GET /v1/health/live`  | Süreç ayakta. Bağımlılığa bakmaz.                                                   |
| `GET /v1/health/ready` | PostgreSQL + Redis erişilebilir → 200; biri yoksa 503 ve `checks` alanında hangisi. |

## Veritabanı (Prisma)

- Şema: `apps/api/prisma/schema.prisma`; migration'lar `apps/api/prisma/migrations/`. Yeni migration: `cd apps/api && npx prisma migrate dev --name <ad>` (yalnız yerel).
- Konteynerdeki API migration çalıştırmaz; önce `db:migrate` uygulanmalı.
- `prisma migrate reset` yerel veriyi siler; gerekirse `docker compose down -v` ile sıfırlayın.

## Sık sorunlar

- **503 / `redis: down`**: `docker compose ps`; `.env`'deki `REDIS_URL` parolası ile `REDIS_PASSWORD` aynı olmalı.
- **Port çakışması**: `.env`'de `POSTGRES_PORT`, `REDIS_PORT`, `API_PORT` değiştir (bağlantı URL'lerini de güncelle).
- **`Geçersiz ortam yapılandırması`**: API eksik/yanlış env ile bilerek açılmaz; mesajdaki alanı düzelt.
- **Arama 503 `ALL_PROVIDERS_FAILED`**: `MOCK_PROVIDER_PROFILE=chaos` ise beklenebilir; `realistic` veya `fast` kullanın.
- **Fırsat vitrini boş**: tohum çalıştırılmamış ya da son 15 dk'da arama yapılmamış olabilir (vitrin yalnız teyitli fırsatları gösterir).
- **`PROVIDER_MODE` / `PAYMENT_MODE` hatası**: Yalnız `mock` / `sandbox` kabul edilir. Bu bir güvenlik kapısıdır.

## Sıfırlama

`docker compose down -v` — yerel veritabanı ve Redis verisini **siler**.
