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

## Sandbox ödeme denemesi

Gerçek kart/para yoktur; ödeme sayfası yalnız "Ödeme başarılı / Reddedildi / 3DS başarısız" düğmeleri sunar.
Migration'lar uygulanmış ve `pnpm dev:api` çalışıyor olmalı (`WORKERS_ENABLED=true` → BullMQ işçileri API sürecinde).

```bash
API=http://localhost:3000/v1
# 1) Hesap (veya misafir: Authorization olmadan devam edin, yanıttaki guestAccessToken'ı saklayın)
TOKEN=$(curl -s $API/auth/register -H 'content-type: application/json' \
  -d '{"email":"deneme@example.com","password":"uzun-bir-parola-1","fullName":"Deneme Kullanıcı","kvkkConsent":true}' | jq -r .accessToken)
# 2) Teklif
OFFER=$(curl -s $API/search/flights -H 'content-type: application/json' \
  -d '{"origin":"IST","destination":"AYT","departureDate":"2027-01-15","passengers":{"adults":1}}' | jq -r '.results[0].offerId')
# 3) Rezervasyon (PRICE_CHANGED dönerse: POST $API/bookings/$ID/accept-price {"acceptedTotal":{...}})
ID=$(curl -s $API/bookings -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -H "Idempotency-Key: $(node -p "crypto.randomUUID()")" -d "{\"offerId\":\"$OFFER\",\"travellers\":[{\"type\":\"ADT\",\"firstName\":\"Ayşe\",\"lastName\":\"Yılmaz\",\"birthDate\":\"1990-05-17\",\"nationalId\":\"10000000146\"}],\"contact\":{\"email\":\"deneme@example.com\",\"phone\":\"+905551112233\"}}" | jq -r .id)
# 4) Ödeme oturumu → checkoutUrl'i tarayıcıda açın
curl -s $API/bookings/$ID/payment-session -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -H "Idempotency-Key: $(node -p "crypto.randomUUID()")" -d '{"returnUrl":"http://localhost:8081/odeme-sonuc"}' | jq -r .checkoutUrl
# 5) Sayfada "Ödeme başarılı" → returnUrl'e yönlenir; birkaç saniye sonra:
curl -s $API/bookings/$ID -H "authorization: Bearer $TOKEN" | jq '{status, isConfirmed, providerReference, timeline: [.timeline[].status]}'
curl -s $API/me/notifications -H "authorization: Bearer $TOKEN" | jq '.items[].template'
```

Beklenen: `AWAITING_PAYMENT → PAYMENT_AUTHORIZED → BOOKING_PENDING → CONFIRMED → CAPTURED → FULFILLED`
(`SANDBOX_PAYMENT_FLOW=CAPTURE_THEN_COMPENSATE` ise `PAYMENT_AUTHORIZED` yerine doğrudan `BOOKING_PENDING`).

- `returnUrl` `PAYMENT_RETURN_URL_ALLOWLIST` öneklerinden biriyle başlamalı; aksi `422`.
- Webhook'u elle göndermek için imza: `t=<unix>,v1=<hex(HMAC-SHA256(SANDBOX_WEBHOOK_SECRET, "<t>.<ham gövde>"))>`.
- Takılan işler: `SELECT topic, status, attempts, last_error FROM outbox_event ORDER BY created_at DESC LIMIT 20;`
  `DEAD` olaylar ve `REQUIRES_MANUAL_REVIEW` rezervasyonlar manuel mutabakat kuyruğudur (uçları Aşama 5).
- İptal: `POST $API/bookings/$ID/cancellation-requests` `{"type":"CANCEL","reason":"PLAN_CHANGED"}` (+ `Idempotency-Key`).

## Sık sorunlar

- **503 / `redis: down`**: `docker compose ps`; `.env`'deki `REDIS_URL` parolası ile `REDIS_PASSWORD` aynı olmalı.
- **Port çakışması**: `.env`'de `POSTGRES_PORT`, `REDIS_PORT`, `API_PORT` değiştir (bağlantı URL'lerini de güncelle).
- **`Geçersiz ortam yapılandırması`**: API eksik/yanlış env ile bilerek açılmaz; mesajdaki alanı düzelt.
- **Arama 503 `ALL_PROVIDERS_FAILED`**: `MOCK_PROVIDER_PROFILE=chaos` ise beklenebilir; `realistic` veya `fast` kullanın.
- **Fırsat vitrini boş**: tohum çalıştırılmamış ya da son 15 dk'da arama yapılmamış olabilir (vitrin yalnız teyitli fırsatları gösterir).
- **Ödeme sonrası durum `BOOKING_PENDING`'de kalıyor**: `WORKERS_ENABLED=true` ve Redis ayakta mı? Mock sağlayıcı geç onay verebilir (`PROVIDER_POLL_INTERVAL_MS` aralıkla yoklanır).
- **`PROVIDER_MODE` / `PAYMENT_MODE` hatası**: Yalnız `mock` / `sandbox` kabul edilir. Bu bir güvenlik kapısıdır.

## Sıfırlama

`docker compose down -v` — yerel veritabanı ve Redis verisini **siler**.
