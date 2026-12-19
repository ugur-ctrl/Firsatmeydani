# Fırsatmeydanı — Claude Code proje talimatı

Türkiye merkezli uçak + otel rezervasyon platformunun MVP'si. Kaynak dokümanlar: `docs/kaynak/`, agent görevleri: `docs/gorevler/` ve `.claude/agents/`.

## Kesin kurallar (her agent, her aşama)

- Gerçek tedarikçi API erişimi ve ticari sözleşme yok: sağlayıcılar yalnız **mock adapter**. Gerçek entegrasyon varmış gibi gösterme.
- Gerçek ödeme yetkisi yok: yalnız **sandbox ödeme adapteri**. Gerçek kart verisi toplama; kart verisi uygulama sunucusundan geçmez.
- Rakip sitelerden scraping, içerik veya tasarım kopyalama yok.
- Arayüz Türkçe, para birimi TRY, ilk pazar Türkiye.
- Backend ↔ frontend tek sözleşme: `packages/contracts/openapi.yaml`. Değişiklik önce orkestratöre; major sürüm Uğur onayı.
- **Dur ve Uğur'a sor:** gerçek para, canlı API anahtarı, üretim dağıtımı, hukuki yorum gerektiren karar.
- Her aşamada test + güvenlik kontrolü + dokümantasyon.
- Kod `PROVIDER_MODE=mock` ve `PAYMENT_MODE=sandbox` dışındaki değerleri reddeder (`apps/api/src/config/env.ts`). Bu kapıyı onaysız gevşetme.

## Komutlar

- `pnpm install` · `pnpm infra:up` (PostgreSQL + Redis) · `pnpm dev:api`
- `pnpm lint` · `pnpm format:check` · `pnpm typecheck` · `pnpm test` · `pnpm test:integration` · `pnpm openapi:lint`

## Durum panosu

https://claude.ai/artifact/F2HxaSEkGE3egZGdqaLk2R (slug `718e22c9-1b4b-4051-84d9-be1f9b56abe6`). Orkestratör her aşama bitişinde, agent takıldığında veya `main`'e birleştirmede panodaki veri dizilerini (stages, agents, events, decisions, tests) günceller.
