# ADR-0001: Monorepo ve araç seçimi

- Durum: Kabul edildi (Aşama 1)
- Tarih: 2026-12-18

## Karar

- **pnpm workspaces** monorepo: `apps/*`, `packages/*`. Hafif; Turborepo/Nx gerekirse sonra eklenir.
- **NestJS 11** API, `/v1` sürüm öneki. Modüler monolit (02 dokümanı).
- **OpenAPI 3.1** şeması ayrı pakette (`packages/contracts`), Redocly ile lint. Kod-öncelikli değil **şema-öncelikli**: orkestratör sahibi, iki taraf buna uyar.
- **Jest + Supertest** testler; birim/e2e mock bağımlılıkla, entegrasyon gerçek PostgreSQL/Redis ile.
- **Zod** ortam doğrulaması; güvenlik kapısı olarak mock/sandbox dışı değerleri reddeder.
- **ESLint (flat) + Prettier**, GitHub Actions CI.

## Sonuçlar

- Aşama 2'de Prisma `apps/api/prisma` altına eklenir; sağlık kontrolü şimdilik doğrudan `pg` kullanır.
- Mobil uygulama (Expo) kendi lint/test ayarlarıyla Aşama 3'te workspace'e katılır.

## Ek (Aşama 2)

- **Prisma 7** (`prisma-client` üreteci, CommonJS çıktı `src/generated/prisma`, git dışı) + **`@prisma/adapter-pg`** sürücü adapter'ı. Üretilen istemci `build`/`typecheck`/`test` betiklerinde `prisma generate` ile oluşturulur. `prisma.config.ts` `DATABASE_URL`'i ortamdan okur.
- OpenAPI ↔ implementasyon uyumu e2e testlerde **ajv (JSON Schema 2020-12)** ile doğrulanır (`apps/api/test/support/openapi.ts`).
- Tracing için yalnız `@opentelemetry/api` (SDK/exporter Aşama 5).
