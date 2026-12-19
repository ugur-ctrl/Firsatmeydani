# Güvenlik kontrolleri

| Kontrol                               | Uygulama                                                                      | Doğrulama                   |
| ------------------------------------- | ----------------------------------------------------------------------------- | --------------------------- |
| Canlı sağlayıcı / gerçek ödeme kapısı | `PROVIDER_MODE` yalnız `mock`, `PAYMENT_MODE` yalnız `sandbox` kabul edilir   | `env.spec.ts`               |
| Yapılandırma doğrulama                | Zod şeması; geçersiz env ile uygulama açılmaz                                 | `env.spec.ts`               |
| HTTP güvenlik başlıkları              | Helmet; `X-Powered-By` kapalı                                                 | `health.e2e.spec.ts`        |
| CORS                                  | Varsayılan kapalı; yalnız `CORS_ORIGINS` listesi                              | `bootstrap.ts`              |
| Ağ maruziyeti                         | Compose portları yalnız `127.0.0.1`                                           | `docker-compose.yml`        |
| Redis kimlik doğrulama                | `requirepass`                                                                 | `docker-compose.yml`        |
| Konteyner                             | Çok aşamalı imaj, root olmayan `node` kullanıcısı, yalnız prod bağımlılıkları | Dockerfile                  |
| Sır yönetimi                          | `.env` git dışı; `.env.example` yalnız yer tutucu                             | `.gitignore`, gitleaks (CI) |
| Bağımlılık açıkları                   | `pnpm audit --audit-level high --prod`                                        | CI `security` işi           |
| Sır sızıntısı taraması                | gitleaks                                                                      | CI `security` işi           |
| CI yetkisi                            | `permissions: contents: read`                                                 | `ci.yml`                    |
| Bağımlılık zaman aşımı                | Sağlık kontrolleri 1,5 sn zaman aşımlı; Redis offline kuyruk kapalı           | `health.service.spec.ts`    |

## Aşama 2 (arama ve sağlayıcılar)

| Kontrol                             | Uygulama                                                                                                | Doğrulama                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Yalnız mock sağlayıcı               | Registry yalnız mock adapter kurar; `PROVIDER_MODE` kapısı değişmedi; yanıtlarda `mock: true`           | `env.spec.ts`, `search.e2e.spec.ts`         |
| Girdi doğrulama                     | Zod `.strict()` şemaları (fazla alan reddi), sayı/uzunluk sınırları, yolcu/bebek kuralları              | `search.schemas.spec.ts`, e2e 422 testleri  |
| Hata sızıntısı yok                  | RFC 9457 filtre; 5xx'te iç ayrıntı/stack dönmez; sağlayıcı hataları kodla eşlenir                       | e2e 404/503/504 testleri                    |
| Sağlayıcı referansı gizli           | `providerOfferRef` yalnız sunucuda; API yanıtlarında yok                                                | `search.e2e.spec.ts`                        |
| Sağlayıcıya aşırı yük / kaskad hata | Sağlayıcı başına rate limit, devre kesici, zaman aşımı, yalnız idempotent okumalarda retry              | `resilience.spec.ts`, e2e devre testi       |
| Çift rezervasyon riski              | `hold/book/cancel` otomatik tekrarlanmaz; `book` idempotency anahtarı alır                              | `resilience.spec.ts`, `mock-adapters.spec`  |
| Para bütünlüğü                      | Kuruş tamsayı, BigInt kur çevrimi; DB `CHECK` (toplam = taban + vergi + ücret, negatif yok, Int sınırı) | `money.spec.ts`, entegrasyon testi          |
| Yanıltıcı fırsat yok                | Referans yalnız iç gözlemlerden (≥10 gözlem, ≥5 gün); yoksa "Güncel teklif"; kanıt yanıtta              | `deal-scoring.spec.ts`, e2e fırsat testleri |
| SQL enjeksiyonu                     | Yalnız Prisma parametreli sorgular; ham SQL yok                                                         | kod incelemesi                              |
| Tohum betiği                        | `NODE_ENV=production`'da çalışmaz; yalnız `offer_id IS NULL` tohum satırlarını siler                    | `prisma/seed.ts`                            |
| Bağımlılık açığı                    | `effect` < 3.22.1 (GHSA-7589-6fvf-x4pw, @prisma/config üzerinden) → pnpm override ile 3.22.x            | `pnpm audit --prod`                         |

Açık konular (sonraki aşamalar): API'ye istemci bazlı hız sınırı/WAF (arama uçları herkese açık), çok örnekli dağıtımda paylaşımlı rate limit/devre durumu (Redis), OpenTelemetry exporter ve PII'siz span öznitelikleri politikası, gözlem verisine bot manipülasyonu koruması.

Aşama 1'de giderilen bulgu: `zod` < 4.6.6 yüksek önem dereceli açık (GHSA-mrhx-c7xc-m3w5) → 4.6.6+'ya yükseltildi.

Sonraki aşamalarda eklenecek: RBAC + yönetici MFA, PII şifreleme, rate limit, webhook HMAC, OWASP ASVS kontrol listesi, audit trail, OpenTelemetry.

## Mobil/web uygulama (Aşama 3)

- **Kart verisi yok:** uygulamada kart alanı bulunmaz. Ödeme, ödeme kuruluşunun barındırılan sayfasında yapılır (bu sürümde yalnız sandbox). E2E akışı her ödeme adımında sayfada kart alanı olmadığını denetler.
- **İstemci ortam değişkenleri herkese açıktır:** `EXPO_PUBLIC_*` değerleri pakete gömülür. Bu değişkenlere hiçbir zaman anahtar veya sır konmaz (`apps/mobile/.env.example`).
- **Oturum:** erişim jetonu yalnız bellekte tutulur. Yenileme jetonu native'de SecureStore'da, web'de `localStorage`'da saklanır. Web için canlıya geçmeden önce httpOnly çerez değerlendirilmeli (açık iş).
- **Misafir rezervasyon jetonu** cihazda saklanır ve yalnız `X-Guest-Access-Token` başlığıyla gönderilir; URL'ye yazılmaz.
- **Bağımlılık denetimi** (`pnpm audit --audit-level high --prod`): high veya critical bulgu yok. 8 moderate bulgu var (`minimatch`, `glob`). Hepsi Expo CLI'nin (`@expo/fingerprint`) ve jest'in (expo-router'ın isteğe bağlı eş bağımlılığı `@testing-library/react-native` üzerinden) derleme/test araçlarından gelir; uygulama paketine girmez ve kullanıcı girdisi işlemez. Düzeltmeleri Expo SDK güncellemesine bağlıdır; `pnpm.overrides` ile zorla yükseltmek Expo araç zincirini bozabileceği için yapılmadı. SDK yükseltmesinde yeniden kontrol edilecek.
- **NetInfo** erişilebilirlik denetimi kapalıdır (`reachabilityShouldRun: () => false`), yani üçüncü taraf bir uca istek atılmaz.
