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
| V2.1.1 parola ≥ 12 karakter                   | Kısmi   | ≥ 10 (Uğur kararı, ASVS önerisi 12); bkz. Aşama 5 bölümü                                           |
| V2.1.7 sızmış parola denetimi                 | Kısmi   | Aşama 6a: çevrimdışı yaygın parola listesi + kalıplar (`common-passwords.ts`); dış servis yok      |
| V2.2.1 kaba kuvvet koruması                   | Var     | IP + e-posta başına hız sınırı                                                                     |
| V2.4.1 güçlü parola özeti                     | Var     | argon2id                                                                                           |
| V2.5.x hesap kurtarma                         | Var     | Aşama 6a: tek kullanımlık, 30 dk, özetli jeton; tüm oturumlar kapanır (e-posta mock)               |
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

Aşama 4'te açık bırakılan konuların durumu aşağıdaki Aşama 5 bölümündedir.

## Aşama 5a — backoffice, personel MFA, gözlemlenebilirlik, sertleştirme

| Kontrol                      | Uygulama                                                                                                                                                                                                                          | Yer                                                            |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Personel MFA                 | TOTP (RFC 6238, SHA-1, 30 sn, 6 hane, ±1 adım). Sır AES-256-GCM ile şifreli (AAD `mfa:<kullanıcı>`). Aynı veya daha eski adımın kodu koşullu güncellemeyle reddedilir (tekrar kullanım yok)                                       | `identity/totp.ts`, `mfa.service.ts`                           |
| Kurtarma kodları             | 10 adet, 80 bit, yalnız bir kez gösterilir; DB'de SHA-256 özeti, tek kullanımlık (koşullu `UPDATE … WHERE used_at IS NULL`); yenileme eskileri siler                                                                              | `mfa.service.ts`, `mfa_recovery_code`                          |
| Backoffice erişimi           | `@StaffOnly(...)`: oturum + rol + JWT `amr` içinde `otp` + DB'de MFA etkin + hesap devre dışı değil. Rol her istekte DB'den okunur (rol geri alınınca jeton beklemeden 403). Ret `ADMIN_ACCESS_DENIED` olarak denetlenir          | `identity/auth.guard.ts`                                       |
| Yetki matrisi                | Tek tablo `ADMIN_ROLES`; testler aynı tabloyla her rol × her ucu dener                                                                                                                                                            | `admin/admin.controller.ts`, `docs/YETKI_MATRISI.md`           |
| Personel oturumu             | MFA etkinleştirmede tüm eski yenileme jetonları iptal; personel yenileme ömrü `STAFF_REFRESH_TTL_HOURS` (varsayılan 12 sa); MFA'sız jetonun yenilemesi MFA kazandırmaz                                                            | `auth.service.ts`                                              |
| PII görünürlüğü              | Açık PII yalnız SUPPORT/ADMIN (detay ekranında, `PII_VIEWED` denetimi); OPERATIONS/FINANCE maskeli; listelerde herkes maskeli. E-posta araması HMAC kör indeksle (düz e-posta saklanmaz)                                          | `admin/admin.presenter.ts`, `common/security/pii-cipher.ts`    |
| Personel işlemleri           | Durum çözümü, iade, talep kararı için zorunlu gerekçe (≥ 10 karakter, PII maskelenerek saklanır); iyimser kilit (`expectedVersion`); para tutulurken kapatma yok                                                                  | `admin/staff-resolution.service.ts`                            |
| Dört göz                     | Personel iadesi `AWAITING_APPROVAL` → yalnız FINANCE/ADMIN onaylar; talep eden onaylayamaz (kod + DB `refund_four_eyes_chk`)                                                                                                      | `admin/admin-refunds.service.ts`, migration `20261219100000_…` |
| Değiştirilemez denetim kaydı | `audit_event` için UPDATE/DELETE/TRUNCATE tetikleyiciyle reddedilir; silme yalnız aynı işlemde `firsatmeydani.audit_retention = on` ile (saklama süresi işi). API'de güncelleme/silme ucu yok. Her admin çağrısı `ADMIN_API_CALL` | migration `20261219100000_…`, `admin-audit.interceptor.ts`     |
| Hız sınırı (admin)           | Kullanıcı başına: okuma 120/dk, yazma 30/dk, mutabakat 10/dk; MFA doğrulama 5/dk, kurulum 5/10 dk                                                                                                                                 | `admin.controller.ts`, `auth.controller.ts`                    |
| Ters vekil                   | `TRUST_PROXY` (false / atlama sayısı / adres listesi); `true` güvensiz olduğu için reddedilir                                                                                                                                     | `bootstrap.ts`                                                 |
| Güvenlik başlıkları          | helmet: CSP `default-src 'none'; frame-ancestors 'none'`, HSTS, `nosniff`, `Referrer-Policy: no-referrer`, CORP same-site, `x-powered-by` kapalı; `/v1/(auth\|me\|admin\|bookings)` için `Cache-Control: no-store`                | `bootstrap.ts`                                                 |
| İstek kimliği                | `X-Request-Id` (geçerli istemci değeri korunur, yoksa UUID); her log satırında ve problem yanıtında (`requestId`, `instance`)                                                                                                     | `observability/request-context.ts`, `common/problem.ts`        |
| Log                          | pino JSON; `authorization`, çerez, misafir jetonu, parola/jeton/sır alanları `[MASKELENDİ]`; mesajlarda e-posta/telefon/TCKN maskelenir; erişim logunda sorgu dizgisi yok                                                         | `observability/logger.ts`                                      |
| OpenTelemetry                | Varsayılan kapalı (uç nokta yoksa SDK başlamaz). Açıkken: sorgu dizgisi span'e yazılmaz, SQL parametreleri kaydedilmez, sağlık uçları izlenmez                                                                                    | `observability/telemetry.ts`                                   |
| Parola alt sınırı            | `PASSWORD_MIN_LENGTH` (10–64, varsayılan 10); **Uğur kararı: 10 karakter kalacak, ASVS önerisi 12**                                                                                                                               | `config/env.ts`, `auth.schemas.ts`                             |
| Personel hesabı              | Yalnız CLI ile (geliştirme/test; üretimde çalışmaz), yalnız ayrılmış test alan adları; rastgele parola bir kez gösterilir                                                                                                         | `prisma/create-staff.ts`                                       |
| Bağımlılıklar                | OpenTelemetry SDK, pino eklendi. `pnpm audit --audit-level high --prod` temiz. `@faker-js/faker` (yalnız geliştirme, redocly üzerinden) `>=10.5.0`'a zorlandı                                                                     | `pnpm-workspace.yaml`                                          |

### OWASP ASVS 4.0.3 — Aşama 5a güncellemesi

Seviye 1'de kalan maddeler ve Seviye 2'nin MFA/oturum maddeleri:

| Madde                                        | Durum | Not                                                                                                            |
| -------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------- |
| V2.1.1 parola ≥ 12 karakter                  | Kısmi | Uğur kararı: alt sınır 10 (ASVS önerisi 12). Değer `PASSWORD_MIN_LENGTH` ile tek yerden yönetilir              |
| V2.1.7 sızmış parola denetimi                | Kısmi | Çevrimdışı liste (kayıt, sıfırlama, personel CLI); tam sızıntı veritabanı/dış servis kararı Uğur'da            |
| V2.5.x hesap kurtarma (müşteri)              | Var   | Aşama 6a; e-posta yalnız mock bildirim (gerçek gönderim sağlayıcı seçimine bağlı)                              |
| V2.7/2.8 (L2) tek kullanımlık doğrulayıcılar | Var   | TOTP; zaman penceresi ±1 adım; tekrar kullanım engeli; hız sınırı                                              |
| V2.8.4/2.8.5 (L2) TOTP tekrar kullanımı      | Var   | Son kabul edilen adım DB'de; aynı kod ikinci kez 401 (e2e testi)                                               |
| V2.5.6/2.8.x (L2) kurtarma kodları           | Var   | Özetlenmiş, tek kullanımlık, yenilenebilir; kullanımı denetlenir                                               |
| V3.3.1/3.3.2 (L2) oturum sonlandırma         | Var   | Çıkışta yenileme iptali; MFA etkinleştirmede tüm oturumlar iptal; devre dışı hesap jetonu anında 401           |
| V3.3.4 (L2) etkin oturumları görme/kapatma   | Var   | Aşama 6a API: `/me/sessions`, ADMIN `/admin/staff/{id}/sessions`; arayüz Aşama 7                               |
| V3.7.1 (L2) hassas işlemde yeniden doğrulama | Kısmi | Admin uçları MFA'lı oturum ister; işlem başına adım yükseltme yok. Personel yenileme ömrü 12 saat              |
| V4.1.5/4.3.1 (L2) yönetim arayüzü MFA        | Var   | Tüm `/v1/admin` uçları MFA'lı personel oturumu ister                                                           |
| V4.2.2 (L2) CSRF                             | Var   | Taşıyıcı jeton (çerez yok)                                                                                     |
| V7.1.3/7.2.x (L2) güvenlik olayları logu     | Var   | Giriş, MFA başarı/başarısızlık, yetki reddi, PII görüntüleme, personel işlemleri denetlenir                    |
| V7.3.3/7.3.4 (L2) log bütünlüğü              | Kısmi | DB denetim kaydı değiştirilemez (tetikleyici); merkezi log toplama ve WORM saklama dağıtımda (RUNBOOK_DAGITIM) |
| V8.1.1 (L2) önbellekte hassas veri           | Var   | Kimlik/rezervasyon/admin yanıtlarında `no-store`                                                               |
| V9.1.x TLS                                   | Açık  | TLS sonlandırma dağıtımda (RUNBOOK_DAGITIM); kodda HSTS başlığı var                                            |
| V14.4.x güvenlik başlıkları                  | Var   | helmet ile tüm yanıtlarda (yukarıdaki tablo)                                                                   |
| V6.4.x anahtar yönetimi (KMS)                | Açık  | Sır yöneticisi/KMS hedef mimaride (RUNBOOK_DAGITIM); kodda sürümlü anahtar + rotasyon desteği var              |

Bilinen sınırlar:

- Kör indeks (e-posta araması) güncel PII anahtarından türetilir. PII anahtarı döndürülünce yeniden indeksleme işi gerekir (henüz yazılmadı; RUNBOOK_DAGITIM'de rotasyon adımı olarak geçer).
- Mutabakat raporu sandbox kayıtlarına dayanır; gerçek PSP mutabakat dosyası PSP seçimine bağlı.
- Gerçek e-posta gönderimi yok (bildirimler `mock: true` kayıt).

## Mobil/web uygulama (Aşama 3)

- **Kart verisi yok:** uygulamada kart alanı bulunmaz. Ödeme, ödeme kuruluşunun barındırılan sayfasında yapılır (bu sürümde yalnız sandbox). E2E akışı her ödeme adımında sayfada kart alanı olmadığını denetler.
- **İstemci ortam değişkenleri herkese açıktır:** `EXPO_PUBLIC_*` değerleri pakete gömülür. Bu değişkenlere hiçbir zaman anahtar veya sır konmaz (`apps/mobile/.env.example`).
- **Oturum:** erişim jetonu yalnız bellekte tutulur. Yenileme jetonu native'de SecureStore'da, web'de `localStorage`'da saklanır. Web için canlıya geçmeden önce httpOnly çerez değerlendirilmeli (açık iş).
- **Misafir rezervasyon jetonu** cihazda saklanır ve yalnız `X-Guest-Access-Token` başlığıyla gönderilir; URL'ye yazılmaz.
- **Bağımlılık denetimi** (`pnpm audit --audit-level high --prod`): high veya critical bulgu yok. 8 moderate bulgu var (`minimatch`, `glob`). Hepsi Expo CLI'nin (`@expo/fingerprint`) ve jest'in (expo-router'ın isteğe bağlı eş bağımlılığı `@testing-library/react-native` üzerinden) derleme/test araçlarından gelir; uygulama paketine girmez ve kullanıcı girdisi işlemez. Düzeltmeleri Expo SDK güncellemesine bağlıdır; `pnpm.overrides` ile zorla yükseltmek Expo araç zincirini bozabileceği için yapılmadı. SDK yükseltmesinde yeniden kontrol edilecek.
- **NetInfo** erişilebilirlik denetimi kapalıdır (`reachabilityShouldRun: () => false`), yani üçüncü taraf bir uca istek atılmaz.

## Personel paneli istemcisi (Aşama 5b)

- **Personel jetonu kalıcı depoda tutulmaz:** erişim ve yenileme jetonu yalnız bellekte (`apps/mobile/src/staff/session.ts`).
  Birim testi ve backoffice e2e'si tarayıcı deposunda jeton olmadığını denetler. Müşteri oturumundan ayrı istemci.
- **MFA QR kodu istemcide üretilir** (`qrcode-generator`, MIT, bağımlılıksız); gizli anahtar hiçbir dış QR servisine
  gitmez. E2E localhost dışına istek yapılmadığını denetler. Kurtarma kodları yalnız etkinleştirme yanıtında bir kez
  gösterilir ve onaydan sonra bellekten silinir.
- **Müşteri hesabıyla personel girişi** reddedilir ve verilen jeton hemen `/auth/logout` ile iptal edilir.
- **401 yenileme** tek seferliktir, `/auth/*` uçlarında tetiklenmez (döngü yok), eşzamanlı isteklerde tek yenileme yapılır.
- **Kişisel veri:** ekran sunucunun döndürdüğünü gösterir; maskeyi istemci açmaz. Listelerde yalnız `contactEmailMasked`.
  FULL görünümde "görüntüleme denetim kaydına yazıldı" uyarısı.
- **Bulgu (düzeltildi):** `refund.status` VARCHAR(16) personel iadesinin `AWAITING_APPROVAL` (17) durumunu
  alamıyordu; PostgreSQL'de iade talebi 500 dönüyordu. Migration `20261220090000_iade_durum_uzunlugu` (VARCHAR(24)).

## Aşama 6a — hesap güvenliği

- **Parola sıfırlama** (`/v1/auth/password-reset/request|confirm`): istek her durumda 202 (hesap varlığı
  sızdırılmaz). Jeton 32 bayt rastgele, veritabanında yalnız SHA-256 özeti; 30 dk geçerli (DB CHECK: en fazla
  1 saat), tek kullanımlık (koşullu güncelleme), yeni istek öncekini geçersiz kılar. Bağlantı outbox yükünde
  şifreli, URL parçasında (`#token=`) taşınır; e-posta gönderilmez (`mock: true` bildirim). Başarılı sıfırlama
  tüm yenileme jetonlarını iptal eder ve "parolanız değişti" bildirimi kaydeder; personelde MFA zorunluluğu
  sürer. Hız sınırı: istek IP başına 10/15 dk + e-posta başına 3/15 dk; onay IP başına 10/15 dk + jeton başına
  5/15 dk. Bilinen kalıntı: kayıtlı/kayıtsız e-posta yanıt süresi farkı birkaç ms (DB yazımı); e-posta
  gönderimi zaten işçide.
- **Yaygın parola reddi** (ASVS V2.1.7, çevrimdışı): kayıt, sıfırlama ve personel CLI aynı kuralı kullanır
  (422 `VALIDATION_ERROR`). Liste küçük ve depodadır; HIBP vb. dış servis kullanılmaz.
- **Oturumlar** (ASVS V3.3.4): oturum = yenileme jetonu ailesi; erişim jetonu `sid` taşır. Personel uçları
  kapatılan oturumun jetonunu hemen reddeder (401 `SESSION_REVOKED`, `ADMIN_ACCESS_DENIED` denetimi).
  ADMIN başka personelin oturumlarını gerekçeyle kapatabilir (`STAFF_SESSIONS_REVOKED`). MFA doğrulaması
  MFA'sız oturumu MFA'lı yeni aileyle değiştirir.
- **Metrikler commit sonrası:** `Repo.afterCommit` kancaları yalnız başarılı transaction'dan sonra çalışır
  (geri alınan/yeniden denenen transaction sayılmaz).
- Parola alt sınırı 10 karakter kalır (Uğur kararı, ASVS önerisi 12).

## Sesle arama — açık onay

- **Sıra:** uygulama içi açık onay → sistem mikrofon/ses tanıma izni → dinleme. Onay yokken izin istenmez, mikrofon
  açılmaz (`apps/mobile/src/features/assistant/useVoice.ts`; birim ve e2e testle sınanır).
- **Veri akışı:** ses, cihazın/tarayıcının ses tanıma hizmetine (örn. Apple, Google; yurt dışı olabilir) gidebilir.
  Bizim sunucumuza ses gitmez, kayıt tutulmaz; dönen metin cihazda ayrıştırılır.
- **Onay kaydı** yalnız cihazdadır (`fm.voiceConsent.v1`: metin sürümü + zaman). Metin anlamlı değişirse
  `VOICE_CONSENT_VERSION` artırılır ve yeniden sorulur. Geri çekme: Hesap → "Sesle arama onayı".
- Mikrofon, ekrandan çıkınca ve uygulama arka plana geçince bırakılır.
- **Açık (hukuk):** onay metni taslaktır. Aydınlatma ile açık rızanın ayrılması, yurt dışı aktarım dayanağı (KVKK md.9)
  ve onayın sunucuda ispatlanabilir tutulup tutulmayacağı canlıya çıkmadan hukuk danışmanınca karara bağlanmalıdır.
