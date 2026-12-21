# Dağıtım runbook'u (hedef mimari ve canlıya geçiş hazırlığı)

> **Durum: yalnız belge.** Bu aşamada gerçek dağıtım, bulut hesabı, alan adı veya canlı anahtar işlemi
> **yapılmadı**. Buradaki her üretim adımı Uğur'un onayını ve aşağıdaki canlıya geçiş listesinin
> tamamlanmasını gerektirir. Kod `PROVIDER_MODE=mock` ve `PAYMENT_MODE=sandbox` dışındaki değerleri reddeder;
> bu kapı ayrı bir kod değişikliği ve Uğur onayı olmadan açılmaz.

## 1. Hedef mimari

```
            İnternet
               │  TLS (yönetilen sertifika)
        ┌──────▼──────┐
        │ Yük dengeleyici / WAF │  hız sınırı, IP itibar, yalnız 443
        └──────┬──────┘
               │  X-Forwarded-For (TRUST_PROXY=1)
   ┌───────────▼───────────┐        ┌────────────────────────┐
   │ API (N kopya, durumsuz)│        │ Worker (M kopya)        │
   │ node dist/main.js      │        │ node dist/worker.js     │
   │ RUN_WORKERS_IN_API=false│       │ BullMQ işçileri,        │
   │                        │        │ outbox aktarıcı, süpürücü│
   └───┬─────────┬──────────┘        └───┬─────────┬──────────┘
       │         │                       │         │
 ┌─────▼───┐ ┌───▼──────────┐      ┌─────▼───┐ ┌───▼──────┐
 │PostgreSQL│ │ Redis (kuyruk,│◄────┤         │ │          │
 │(yönetilen│ │ hız sınırı)   │     │  aynı   │ │  aynı    │
 │ HA + PITR)│ └──────────────┘     └─────────┘ └──────────┘
 └─────────┘
       ▲ sırlar: sır yöneticisi (KMS ile şifreli) → çalışma anında env
       ▲ OTLP → OpenTelemetry Collector → izleme/metrik arka ucu; JSON log → merkezi log deposu
```

| Bileşen        | Hedef                                                                                          | Not                                                            |
| -------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| API            | Konteyner (`apps/api/Dockerfile`, root olmayan kullanıcı), en az 2 kopya, yatay ölçek          | Durumsuz; oturum JWT + DB'de yenileme jetonu                   |
| Worker         | Aynı imaj, `command: node dist/worker.js`, en az 2 kopya                                       | BullMQ işleri idempotent; outbox satırı tek kaynak             |
| PostgreSQL 17  | Yönetilen, çoklu AZ, otomatik yedek + zaman noktasına dönüş (PITR), TLS zorunlu                | Uygulama kullanıcısı DDL yetkisiz; migration ayrı kullanıcıyla |
| Redis 7        | Yönetilen, parola + TLS, `appendonly`; kuyruk kaybında outbox yeniden aktarır                  | `QUEUE_PREFIX` ortama özel                                     |
| Sır yöneticisi | Bulut sır yöneticisi + KMS; uygulama kimliğiyle (statik anahtar yok) okunur                    | Aşağıdaki sır listesi                                          |
| OTel Collector | Ayrı servis; API/worker `OTEL_EXPORTER_OTLP_ENDPOINT` ile OTLP/HTTP gönderir                   | Collector'da PII süzgeci (attributes processor) önerilir       |
| Log            | stdout JSON (pino) → merkezi log deposu; denetim olayları ayrıca WORM/değiştirilemez saklamaya | Log saklama süresi KVKK incelemesine bağlı                     |
| Kenar          | Yönetilen TLS, WAF, HSTS; `/v1/admin` yalnız VPN/kurumsal IP listesinden (öneri)               | Admin arayüzü ayrı alan adında                                 |

Bulut sağlayıcısı ve bölge seçilmedi. Veri yerelleştirme (KVKK yurt dışı aktarım) kararı hukuk incelemesiyle
verilecek; seçimden önce Türkiye'de barındırma seçeneği değerlendirilmeli.

## 2. Ortamlar

| Ortam     | Amaç                          | Sağlayıcı / ödeme                                     | Veri                           | Dağıtım                                     |
| --------- | ----------------------------- | ----------------------------------------------------- | ------------------------------ | ------------------------------------------- |
| `dev`     | Geliştirici makinesi, compose | `mock` / `sandbox`                                    | Sahte                          | Yerel (`RUNBOOK_YEREL.md`)                  |
| `staging` | Sürüm adayı, kabul testi      | `mock` / `sandbox` (PSP test ortamı sözleşme sonrası) | Sahte, üretimden kopya **yok** | CI'dan imaj, elle onay                      |
| `prod`    | Canlı                         | Canlı değerler **yalnız** Bölüm 9 tamamlanınca        | Gerçek                         | Staging'de doğrulanmış imaj, iki kişi onayı |

Kurallar: ortamlar ayrı hesap/proje, ayrı ağ, ayrı sırlar. Üretim verisi staging'e kopyalanmaz. Aynı imaj
(digest) staging'den üretime taşınır; ortam farkı yalnız env/sır.

## 3. Ortam değişkenleri ve sırlar

| Ad                                                                | Tür          | Kaynak                 | Rotasyon                                                                                                                                                 |
| ----------------------------------------------------------------- | ------------ | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                    | Sır          | Sır yöneticisi         | 90 gün; çift kullanıcıyla kesintisiz (yeni kullanıcı → dağıt → eskisini kaldır)                                                                          |
| `REDIS_URL`                                                       | Sır          | Sır yöneticisi         | 90 gün                                                                                                                                                   |
| `JWT_SECRET`                                                      | Sır          | Sır yöneticisi         | 180 gün veya şüphede hemen. Rotasyonda tüm erişim jetonları geçersiz olur (15 dk ömür); planlı pencere                                                   |
| `PII_ENCRYPTION_KEY` + `PII_KEY_VERSION`                          | Sır          | KMS ile şifreli        | Yıllık. Yeni anahtar + sürüm artır, eskisi `*_PREVIOUS`; kör indeks: `pnpm --filter @firsatmeydani/api pii:reindex` (§3a); yeniden şifreleme işi Aşama 7 |
| `SANDBOX_WEBHOOK_SECRET` → PSP webhook sırrı                      | Sır          | Sır yöneticisi         | PSP panelinden; çift imza dönemi PSP'ye bağlı                                                                                                            |
| `PROVIDER_MODE`, `PAYMENT_MODE`                                   | Kapı         | Dağıtım yapılandırması | Değiştirmek = kod değişikliği + Uğur onayı                                                                                                               |
| `PUBLIC_BASE_URL`, `CORS_ORIGINS`, `PAYMENT_RETURN_URL_ALLOWLIST` | Yapılandırma | Dağıtım                | https zorunlu (üretimde kod denetler)                                                                                                                    |
| `TRUST_PROXY`                                                     | Yapılandırma | Dağıtım                | Yük dengeleyici atlama sayısı (ör. `1`); `true` reddedilir                                                                                               |
| `RUN_WORKERS_IN_API=false`, `QUEUE_PREFIX`                        | Yapılandırma | Dağıtım                | Ortama özel önek (`stg`, `prod`)                                                                                                                         |
| `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_SERVICE_NAME`, `LOG_LEVEL`   | Yapılandırma | Dağıtım                | —                                                                                                                                                        |
| `PASSWORD_MIN_LENGTH` (10), `STAFF_REFRESH_TTL_HOURS` (12)        | Politika     | Dağıtım                | Değişiklik güvenlik kararıdır (Uğur)                                                                                                                     |

Kod üretimde (`NODE_ENV=production`) zayıf/yer tutucu sırları ve http adresleri reddeder (`config/env.ts`).
Sırlar imaja, repoya, CI loglarına yazılmaz; CI'da gitleaks taraması var.

## 4. Migration stratejisi

- Migration'lar uygulama başlangıcında **çalışmaz**. Dağıtım hattında ayrı, tek seferlik iş: `prisma migrate deploy`
  (DDL yetkili ayrı kullanıcı), ardından uygulama dağıtımı.
- **Genişlet → taşı → daralt**: önce geriye uyumlu ekleme (yeni sütun nullable/varsayılanlı), uygulama iki şemayla
  da çalışır; veri taşıma ayrı iş; eski sütun/kısıt kaldırma bir sonraki sürümde.
- Kilit riski olan işlemler (büyük tabloda index) `CREATE INDEX CONCURRENTLY` ile elle hazırlanmış migration'da.
- Her migration staging'de üretim boyutuna yakın sahte veriyle denenir; süre ve kilit ölçülür.
- `audit_event` tetikleyicileri migration'la gelir; denetim kaydı silme yalnız saklama işi (`firsatmeydani.audit_retention`).

## 5. Dağıtım ve geri alma

Dağıtım (onaylı sürüm, staging'de doğrulanmış imaj digest'i):

1. Değişiklik kaydı + iki kişi onayı (biri Uğur veya yetkilendirdiği kişi).
2. Migration işi (Bölüm 4). Başarısızsa dağıtım durur.
3. Worker'lar ve API kademeli (rolling / canary %10 → %50 → %100), her adımda Bölüm 7 alarmları ve
   `GET /v1/health/ready` izlenir.
4. Duman testi: sağlık, arama (mock), sandbox ödeme akışı staging'de; üretimde salt okunur kontroller.

Geri alma:

- **Uygulama**: önceki imaj digest'ine dön (genişlet/daralt kuralı sayesinde şema geriye uyumludur).
- **Migration**: geri alma migration'ı yazılmaz; ileri düzeltme (yeni migration). Veri bozan bir migration'da
  PITR ile ayrı örneğe dönüş + karşılaştırma, ardından kontrollü düzeltme.
- **Kuyruk**: worker durdurulduğunda outbox satırları `PENDING` kalır; yeniden başlayınca aktarılır.
  `DEAD` olaylar backoffice manuel inceleme kuyruğunda görünür.
- Para hareketi şüphesinde: worker'ları durdur, mutabakat raporunu (`/v1/admin/reconciliation`) al, FINANCE ile çöz.

## 6. Yedekleme ve felaket kurtarma

| Hedef | Öneri                                                             |
| ----- | ----------------------------------------------------------------- |
| RPO   | ≤ 5 dk (PostgreSQL sürekli WAL arşivi / PITR)                     |
| RTO   | ≤ 1 saat (yönetilen yedekten yeni örnek + imajı yeniden başlatma) |

- PostgreSQL: günlük tam yedek, 35 gün saklama, PITR; yedekler ayrı hesapta/bölgede, şifreli. Üç ayda bir geri
  yükleme tatbikatı (staging'e, süre ölçülür).
- Redis: kaybı kabul edilebilir (outbox kaynak); hız sınırı sayaçları sıfırlanır.
- PII anahtarları: KMS'de silme koruması; anahtar kaybı = şifreli verinin kaybı. Anahtar yedeği ve erişim prosedürü
  iki kişilik kontrol altında.
- Bölge kaybı: ikinci bölgede yedekten ayağa kaldırma prosedürü (RTO hedefi bölge kaybı için 4 saat önerisi).

## 7. İzleme ve alarmlar

| Alarm                           | Eşik (öneri)                                  | Kaynak                                                                                                        |
| ------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| API hazır değil                 | `/v1/health/ready` 2 dk boyunca 503           | Yük dengeleyici sağlık denetimi                                                                               |
| 5xx oranı                       | > %2 (5 dk)                                   | HTTP span/metrik                                                                                              |
| p95 gecikme                     | Arama > 3 sn, diğer > 1 sn (10 dk)            | HTTP span                                                                                                     |
| Sağlayıcı devre kesici açık     | Herhangi bir sağlayıcı `OPEN` > 5 dk          | `/v1/admin/providers`, `provider.*` span                                                                      |
| Outbox birikmesi                | `PENDING` en eski > 5 dk veya > 500 satır     | DB sorgusu / `fm.outbox.*` metrik                                                                             |
| Dead-letter                     | Yeni `DEAD` outbox olayı (anında)             | `fm.outbox.processed{outcome=dead}`                                                                           |
| Manuel inceleme                 | `REQUIRES_MANUAL_REVIEW` > 0, 30 dk çözülmedi | Backoffice kuyruğu                                                                                            |
| Mutabakat uyuşmazlığı           | Günlük raporda `HIGH` uyuşmazlık              | İşçide günlük iş (`RECONCILIATION_CRON`, audit `RECONCILIATION_ALERT`, metrik `fm.reconciliation.mismatches`) |
| Webhook imza reddi              | > 10/5 dk                                     | `fm.webhook.events{result=rejected}`                                                                          |
| Giriş/MFA başarısızlığı         | Hesap başına > 10/10 dk, toplam ani artış     | Denetim kaydı (`MFA_FAILED`, giriş)                                                                           |
| Yetki reddi (admin)             | `ADMIN_ACCESS_DENIED` ani artış               | Denetim kaydı                                                                                                 |
| DB bağlantı havuzu / disk / CPU | Havuz > %80, disk > %80                       | Yönetilen servis metrikleri                                                                                   |
| Redis bellek / bağlantı         | > %80                                         | Yönetilen servis metrikleri                                                                                   |
| Sertifika bitişi                | < 21 gün                                      | Kenar                                                                                                         |

Nöbet: alarm → nöbetçi (destek saatleri ve dışı ayrı tanımlanacak). Olay sonrası inceleme şablonu açılacak.

## 8. Personel hesapları (üretim)

- Hesap açma/kapatma kimlik sağlayıcı (SSO) ile yapılması hedeflenir; o zamana kadar ADMIN'in yaptığı, iki kişi
  onaylı, denetlenen bir yönetim işlemi. `staff:create` betiği üretimde çalışmaz.
- MFA zorunlu (kodda uygulanıyor). Ayrılan personelin hesabı aynı gün devre dışı (`disabled_at`); jetonları anında geçersiz olur.
- Üç ayda bir rol gözden geçirmesi (en az yetki).

## 9. Canlıya geçiş kontrol listesi

Aşağıdakilerin **tamamı** işaretlenmeden `PROVIDER_MODE`/`PAYMENT_MODE` kapısı açılmaz ve üretim dağıtımı yapılmaz.
Kapının açılması için ayrı kod değişikliği ve **Uğur'un yazılı onayı** gerekir.

Hukuk ve ticari:

- [ ] TÜRSAB üyeliği / seyahat acentesi işletme belgesi (A grubu) veya yetkili acente ile çalışma modeli netleşti
- [ ] Gerçek sağlayıcı (GDS/konsolidatör/otel bankası) sözleşmeleri imzalandı; test ve canlı erişim bilgileri sır yöneticisinde
- [ ] Ödeme kuruluşu (PSP) sözleşmesi; PCI DSS kapsamı (barındırılan ödeme sayfası, SAQ A hedefi) doğrulandı
- [ ] KVKK: aydınlatma metni, açık rıza metinleri, VERBİS kaydı, veri işleme envanteri, yurt dışı aktarım kararı, saklama/imha politikası
- [ ] Mesafeli satış sözleşmesi, ön bilgilendirme formu, iptal/iade koşulları hukukça onaylandı
- [ ] Fiyat/fırsat gösterimi (reklam mevzuatı) hukukça onaylandı

Teknik:

- [ ] Gerçek sağlayıcı adapterleri yazıldı, sözleşme testleri geçti; mock adapterler üretim yapılandırmasından çıkarıldı
- [ ] Gerçek PSP adapteri (barındırılan ödeme sayfası, webhook imza şeması) sandbox'ta uçtan uca denendi
- [ ] Sır yöneticisi/KMS, anahtar rotasyon prosedürü ve kör indeks yeniden hesaplama işi hazır
- [ ] Yedekten geri yükleme tatbikatı yapıldı (RPO/RTO ölçüldü)
- [ ] Alarmlar (Bölüm 7) kuruldu ve tetiklenerek denendi
- [ ] Sızma testi (dış) ve ASVS L2 gözden geçirmesi; açık bulgular kapatıldı
- [ ] Gerçek e-posta gönderimi (SPF/DKIM/DMARC) ve şablonların hukuk onayı
- [ ] Yük testi (arama ve rezervasyon akışı, sağlayıcı kotalarıyla uyumlu)

Onay:

- [ ] **Uğur onayı**: `PROVIDER_MODE`/`PAYMENT_MODE` kapısının açılması ve üretim dağıtımı (tarih, sürüm, onaylayan)

## 3a. PII anahtar rotasyonu — kör indeks yeniden hesaplama

1. Yeni anahtarı `PII_ENCRYPTION_KEY` + artırılmış `PII_KEY_VERSION` olarak, eskisini
   `PII_ENCRYPTION_KEY_PREVIOUS` + `PII_KEY_VERSION_PREVIOUS` olarak dağıt (API + işçi). Bu sürede backoffice
   e-posta araması her iki anahtarın özetiyle yapılır.
2. `pnpm --filter @firsatmeydani/api pii:reindex [--batch 500] [--max-batches N]` çalıştır. Partili,
   kaldığı yerden devam eder (yalnız `contact_email_hash_version` güncel olmayan satırlar), idempotent;
   rezervasyon sürümünü artırmaz. Yarıda kalırsa yeniden çalıştır.
3. Çıktı `çözülemeyen=0` ve "Tamamlandı" demeden önceki anahtarı kaldırma (çıkış kodu 2 = çözülemeyen satır var).
4. PII alanlarının yeni anahtarla yeniden şifrelenmesi ayrı iştir (Aşama 7).
