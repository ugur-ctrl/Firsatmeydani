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

## Aşama 4 — kimlik, rezervasyon, sandbox ödeme

| Kontrol               | Uygulama                                                                                                                                                                     | Yer                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Parola saklama        | argon2id (m=19456 KiB, t=2, p=1); en az 10 karakter; bilinmeyen e-postada da sahte doğrulama (zamanlama farkı yok); hata mesajı genel (`INVALID_CREDENTIALS`)                | `identity/password.ts`, `auth.service.ts`            |
| Erişim jetonu         | HS256 JWT, 15 dk, `JWT_SECRET`; başlık birebir eşleşmeli (`alg` karışıklığı yok), `iss/aud/exp/nbf` denetimi                                                                 | `identity/jwt.ts`                                    |
| Yenileme jetonu       | Opak, DB'de yalnız SHA-256 özeti; her kullanımda rotasyon; kullanılmış jeton tekrar gelirse tüm aile iptal (`REFRESH_TOKEN_REUSED`) + audit                                  | `identity/token.service.ts`                          |
| Misafir erişimi       | `guestAccessToken` yalnız oluşturma yanıtında bir kez döner; DB'de SHA-256 özeti; `X-Guest-Access-Token` ile sabit zamanlı karşılaştırma                                     | `booking.service.ts`                                 |
| Yetkilendirme / IDOR  | Rezervasyon yalnız sahibi (veya misafir jetonu) görür; başkasınınki `404` (varlık sızdırılmaz). RBAC: `CUSTOMER/SUPPORT/OPERATIONS/FINANCE/ADMIN`, `@Roles()` + `RolesGuard` | `auth.guard.ts`, `booking.service.ts#authorize`      |
| PII şifreleme         | AES-256-GCM alan düzeyi, rastgele IV, AAD = kayıt kimliği (satır kopyalama engeli), anahtar sürümü önekli (`v1.…`), önceki anahtarla çözme (rotasyon)                        | `common/security/pii-cipher.ts`, `booking.pii.ts`    |
| Şifreli alanlar       | Yolcu/misafir/iletişim (`Booking.piiEncrypted`), kullanıcı ad/telefon, bildirim alıcı + gövde, idempotency yanıtı, iptal notu. E-posta (giriş kimliği) düz                   | `prisma/schema.prisma`                               |
| Log maskeleme         | Bildirimlerde `recipientMasked`; `redactPii` ile e-posta/telefon/TCKN/pasaport maskesi; istek gövdesi loglanmaz                                                              | `common/security/mask.ts`                            |
| Kart verisi           | Uygulama kart verisi **almaz**: sandbox ödeme sayfasında kart alanı yok, şemada kart alanı yok; gerçek PSP'de barındırılan ödeme sayfası/SDK                                 | `payment/sandbox-checkout.controller.ts`             |
| Webhook doğrulama     | HMAC-SHA256 `X-Signature: t=…,v1=…`, ham gövde, ±5 dk, sabit zamanlı karşılaştırma, imza ayrıştırmadan önce; `eventId` tekil, tekrar/sıra dışı olay güvenli                  | `payment/webhook-signature.ts`, `webhook.service.ts` |
| Sandbox ödeme sayfası | Yalnız `PAYMENT_MODE=sandbox`'ta yüklenir; script yok, nonce'lu CSP, `form-action` yalnız self + izinli dönüş adresleri, `returnUrl` izin listesi (açık yönlendirme yok)     | `booking.module.ts`, `booking.config.ts`             |
| Hız sınırı            | Redis sabit pencere (Lua INCR+PEXPIRE): kayıt 10/10 dk, giriş 20/dk IP + 5/dk e-posta, yenileme 30/dk, webhook 300/dk. `429` + `Retry-After`. Redis yoksa açık geçer (log)   | `common/security/rate-limiter.ts`                    |
| Idempotency           | Para/rezervasyon etkili POST'larda zorunlu UUID anahtar; gövde özeti; farklı gövde `422`; eşzamanlı `409`; 24 saat                                                           | `booking/idempotency.service.ts`                     |
| Durum bütünlüğü       | Tek geçiş tablosu, iyimser kilit, PNR'siz onay yok (kod + DB `CHECK`), para tutarları için DB `CHECK`'leri                                                                   | `state-machine.ts`, migration `20261218210000_…`     |
| Audit trail           | Her durum geçişi `BookingTransition` + `AuditEvent`; giriş/kayıt/jeton yeniden kullanımı, webhook reddi, dead-letter, manuel inceleme olayları                               | `audit/audit.ts`                                     |
| Sır yönetimi          | `JWT_SECRET`, `PII_ENCRYPTION_KEY`, `SANDBOX_WEBHOOK_SECRET` üretimde zorunlu; varsayılan/zayıf değer reddi (zod); `.env.example` yalnız geliştirme yer tutucuları           | `config/env.ts`                                      |
| Ödeme kapısı          | `PAYMENT_MODE` yalnız `sandbox`; sandbox dışı ödeme adapteri yok                                                                                                             | `config/env.ts`                                      |
| Bağımlılıklar         | `argon2`, `bullmq` eklendi; `pnpm audit --audit-level high --prod` temiz                                                                                                     | `apps/api/package.json`                              |

### OWASP ASVS 4.0.3 Seviye 1 — ilgili maddeler

| Madde                                         | Durum   | Not                                                                                                |
| --------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------- |
| V2.1.1 parola ≥ 12 karakter                   | Kısmi   | Şu an ≥ 10; 12'ye çıkarma Aşama 5 kararı (sözleşmede `minLength: 10`)                              |
| V2.1.7 sızmış parola denetimi                 | Açık    | HIBP benzeri kontrol yok (dış servis gerektirir)                                                   |
| V2.2.1 kaba kuvvet koruması                   | Var     | IP + e-posta başına hız sınırı                                                                     |
| V2.4.1 güçlü parola özeti                     | Var     | argon2id                                                                                           |
| V2.5.x hesap kurtarma                         | Açık    | Parola sıfırlama akışı yok (Aşama 5)                                                               |
| V3.5.1/3.5.3 jeton iptali, imzalı jeton       | Var     | Yenileme rotasyonu + aile iptali; JWT imza/alg denetimi; çıkışta yenileme iptali                   |
| V4.1.1/4.1.3 sunucu tarafı yetki, en az yetki | Var     | Global `AuthGuard` + `RolesGuard`; varsayılan rol `CUSTOMER`                                       |
| V4.2.1 IDOR                                   | Var     | Sahiplik denetimi, `404`; e2e testi                                                                |
| V5.1.x girdi doğrulama                        | Var     | zod `strictObject`, pozitif liste, TCKN/pasaport/yaş doğrulama                                     |
| V5.3.x çıktı kodlama                          | Var     | Ödeme sayfasında HTML kaçışlama; JSON yanıtlar                                                     |
| V6.2.1/6.2.2 onaylı kriptografi               | Var     | AES-256-GCM, Node `crypto`; kendi algoritmamız yok                                                 |
| V6.4.x anahtar yönetimi                       | Kısmi   | Env + sürümlü anahtar; KMS/sır yöneticisi Aşama 5                                                  |
| V7.1.1 loglarda hassas veri yok               | Var     | Maskeleme; parola/jeton/kart loglanmaz                                                             |
| V8.3.1 hassas veri URL'de yok                 | Var     | Misafir jetonu başlıkta (`X-Guest-Access-Token`); ödeme dönüşünde yalnız kimlik + sonuç            |
| V9.1.x TLS                                    | Aşama 5 | Üretimde `PUBLIC_BASE_URL` https zorunlu; TLS sonlandırma dağıtımda                                |
| V10.3.x bütünlük                              | Var     | Lockfile, `pnpm audit`                                                                             |
| V11.1.x iş mantığı sırası/limitleri           | Var     | Durum makinesi, idempotency, hız sınırı, ödeme penceresi                                           |
| V13.1.x/13.2.x API güvenliği                  | Var     | Tek OpenAPI sözleşmesi, RFC 9457 hatalar, ajv yanıt doğrulaması                                    |
| V14.4.x güvenlik başlıkları                   | Kısmi   | Ödeme sayfasında CSP (`frame-ancestors 'none'`)/`Referrer-Policy`/`no-store`; genel helmet Aşama 5 |

Açık konular (Aşama 5): yönetici MFA ve backoffice uçları (manuel mutabakat), ayrı işçi süreci, ters vekil arkasında
`trust proxy` (hız sınırı için doğru istemci IP'si), sır yöneticisi/KMS, OpenTelemetry, gerçek e-posta gönderimi
(şu an yalnız `mock: true` kayıt), PSP seçimi sonrası gerçek webhook imza şeması.

Sonraki aşamalarda eklenecek: yönetici MFA, OpenTelemetry, KMS.

Sonraki aşamalarda eklenecek: RBAC + yönetici MFA, PII şifreleme, rate limit, webhook HMAC, OWASP ASVS kontrol listesi, audit trail, OpenTelemetry.

## Mobil/web uygulama (Aşama 3)

- **Kart verisi yok:** uygulamada kart alanı bulunmaz. Ödeme, ödeme kuruluşunun barındırılan sayfasında yapılır (bu sürümde yalnız sandbox). E2E akışı her ödeme adımında sayfada kart alanı olmadığını denetler.
- **İstemci ortam değişkenleri herkese açıktır:** `EXPO_PUBLIC_*` değerleri pakete gömülür. Bu değişkenlere hiçbir zaman anahtar veya sır konmaz (`apps/mobile/.env.example`).
- **Oturum:** erişim jetonu yalnız bellekte tutulur. Yenileme jetonu native'de SecureStore'da, web'de `localStorage`'da saklanır. Web için canlıya geçmeden önce httpOnly çerez değerlendirilmeli (açık iş).
- **Misafir rezervasyon jetonu** cihazda saklanır ve yalnız `X-Guest-Access-Token` başlığıyla gönderilir; URL'ye yazılmaz.
- **Bağımlılık denetimi** (`pnpm audit --audit-level high --prod`): high veya critical bulgu yok. 8 moderate bulgu var (`minimatch`, `glob`). Hepsi Expo CLI'nin (`@expo/fingerprint`) ve jest'in (expo-router'ın isteğe bağlı eş bağımlılığı `@testing-library/react-native` üzerinden) derleme/test araçlarından gelir; uygulama paketine girmez ve kullanıcı girdisi işlemez. Düzeltmeleri Expo SDK güncellemesine bağlıdır; `pnpm.overrides` ile zorla yükseltmek Expo araç zincirini bozabileceği için yapılmadı. SDK yükseltmesinde yeniden kontrol edilecek.
- **NetInfo** erişilebilirlik denetimi kapalıdır (`reachabilityShouldRun: () => false`), yani üçüncü taraf bir uca istek atılmaz.
