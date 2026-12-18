# Güvenlik kontrolleri — Aşama 1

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

Aşama 1'de giderilen bulgu: `zod` < 4.6.6 yüksek önem dereceli açık (GHSA-mrhx-c7xc-m3w5) → 4.6.6+'ya yükseltildi.

Sonraki aşamalarda eklenecek: RBAC + yönetici MFA, PII şifreleme, rate limit, webhook HMAC, OWASP ASVS kontrol listesi, audit trail, OpenTelemetry.
