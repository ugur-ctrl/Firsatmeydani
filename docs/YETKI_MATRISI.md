# Yetki matrisi (backoffice)

Kaynak tablo kodda tek yerdedir: `apps/api/src/modules/admin/admin.controller.ts` → `ADMIN_ROLES`. Bu belge onun
okunur hâlidir; değişiklik önce kodda yapılır, testler (`test/admin.e2e.spec.ts`) her rol × her uç için aynı
tabloyu kullanır.

## Roller

| Rol          | Kim                                | İlke                                                                |
| ------------ | ---------------------------------- | ------------------------------------------------------------------- |
| `CUSTOMER`   | Müşteri                            | Backoffice'e erişemez (403)                                         |
| `SUPPORT`    | Müşteri destek                     | Müşteriyle konuşur: açık kişisel veriyi görür, işlem başlatır       |
| `OPERATIONS` | Operasyon (sağlayıcı, rezervasyon) | Rezervasyon durumunu çözer, talep karar verir; kişisel veri maskeli |
| `FINANCE`    | Finans                             | İade onaylar/reddeder, mutabakat; kişisel veri maskeli              |
| `ADMIN`      | Yönetici                           | Tüm uçlar ve denetim kaydı                                          |

Bir kullanıcının birden fazla rolü olabilir; yetki rollerin birleşimidir.

## Ön koşullar (tüm `/v1/admin` uçları)

1. Geçerli erişim jetonu (yoksa 401).
2. Personel rolü (aksi halde 403 `FORBIDDEN`).
3. Oturum TOTP ile doğrulanmış (jetonda `amr: ["pwd","otp"]`) ve hesapta MFA etkin; aksi halde 403 `MFA_REQUIRED`
   (`/v1/auth/mfa/setup` → `/v1/auth/mfa/activate`, sonraki girişlerde `/v1/auth/mfa/verify`).
4. Hesap devre dışı değil (aksi halde 401). Roller her istekte veritabanından okunur.

Her ret `ADMIN_ACCESS_DENIED`, her çağrı `ADMIN_API_CALL` olarak denetim kaydına yazılır.

## Uç × rol

| Uç                                                | İşlem                         | SUPPORT | OPERATIONS |  FINANCE  | ADMIN  |
| ------------------------------------------------- | ----------------------------- | :-----: | :--------: | :-------: | :----: |
| `GET /admin/bookings`                             | Rezervasyon arama/liste       |    ✓    |     ✓      |     ✓     |   ✓    |
| `GET /admin/bookings/{id}`                        | Detay (PII role göre)         | ✓ açık  | ✓ maskeli  | ✓ maskeli | ✓ açık |
| `GET /admin/manual-review`                        | Manuel inceleme kuyruğu       |    ✓    |     ✓      |           |   ✓    |
| `POST /admin/bookings/{id}/resolution`            | Personel durum çözümü         |         |     ✓      |           |   ✓    |
| `GET /admin/refunds`                              | İade kuyruğu                  |         |     ✓      |     ✓     |   ✓    |
| `POST /admin/bookings/{id}/refunds`               | İade talebi                   |    ✓    |     ✓      |           |   ✓    |
| `POST /admin/refunds/{id}/approve` · `/reject`    | İade onayı/reddi (dört göz)   |         |            |     ✓     |   ✓    |
| `GET /admin/cancellation-requests`                | İptal/değişiklik talepleri    |    ✓    |     ✓      |           |   ✓    |
| `POST /admin/cancellation-requests/{id}/decision` | Talep kararı                  |         |     ✓      |           |   ✓    |
| `GET /admin/providers`                            | Sağlayıcı/devre kesici durumu |    ✓    |     ✓      |           |   ✓    |
| `GET /admin/reconciliation`                       | Mutabakat raporu              |         |            |     ✓     |   ✓    |
| `GET /admin/audit-events`                         | Denetim kaydı (yalnız okuma)  |         |            |           |   ✓    |
| `GET /admin/staff/{userId}/sessions`              | Personel oturumları           |         |            |           |   ✓    |
| `POST /admin/staff/{userId}/sessions/revoke`      | Personel oturumu kapatma      |         |            |           |   ✓    |

## Kişisel veri görünürlüğü

- **Açık (`pii.access: FULL`)**: SUPPORT, ADMIN — yalnız rezervasyon detayında. Her görüntüleme `PII_VIEWED` olarak denetlenir.
- **Maskeli (`MASKED`)**: OPERATIONS, FINANCE — ad/soyad baş harf, e-posta kısmi, telefon son haneler, kimlik/pasaport no son haneler, doğum tarihi yok.
- Listelerde (arama, kuyruklar) iletişim e-postası her rol için maskelidir.
- Personel notları ve gerekçeler kaydedilmeden önce serbest metindeki e-posta/telefon/TCKN maskelenir.

## İş kuralları

- Durum çözümü yalnız `REQUIRES_MANUAL_REVIEW` durumundan ve gerekçe (≥ 10 karakter) ile. `CONFIRMED` için sağlayıcıda doğrulanmış PNR/voucher gerekir; para tutulurken `CANCELLED/FAILED/REFUNDED` yapılamaz (önce `VOID_OR_REFUND_PENDING`).
- İade: talep eden kişi onaylayamaz (kod + veritabanı kısıtı). Para hareketi yalnız onaydan sonra, sandbox ödeme adapteri üzerinden.
- Denetim kaydı değiştirilemez; API'de güncelleme/silme ucu yoktur.

## Personel hesabı açma (geliştirme/test)

```bash
set -a && . ./.env && set +a
pnpm --filter @firsatmeydani/api staff:create --email destek1@example.test --role SUPPORT --name "Test Destek"
```

Yalnız ayrılmış test alan adları (`example.com/.org/.net`, `*.test`, `*.example`, `*.invalid`) kabul edilir; betik
`NODE_ENV=production`'da çalışmaz. Üretimde personel hesabı açma ve kapatma süreci `RUNBOOK_DAGITIM.md`'dedir.

Kendi oturumları (`GET /me/sessions`, `DELETE /me/sessions/{id}`, `POST /me/sessions/revoke-others`) her oturum
sahibine açıktır (müşteri dahil); parola sıfırlama uçları kimlik gerektirmez.
