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
