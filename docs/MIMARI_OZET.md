# Mimari özet, açık kararlar ve uygulama planı

Kaynak: `docs/kaynak/01–03`, `docs/gorevler/`. Tarih: 18 Aralık 2026.

## Kısa mimari özet

- **Biçim:** Modüler monolit (NestJS + TypeScript), ileride servis ayrımına uygun modül sınırları.
- **Veri:** PostgreSQL (kanonik model, Prisma 7 + pg sürücü adapter'ı), Redis (önbellek + BullMQ kuyrukları).
- **Sözleşme:** `packages/contracts/openapi.yaml` tek doğru kaynak; frontend istemcisi bu şemadan üretilir.
- **Modüller:** Identity · Search · ProviderAdapters · CanonicalCatalog · OfferNormalization · DealScoring · Pricing · BookingOrchestrator · Payment · Refunds · Notifications · Backoffice · Analytics · Audit.
- **Sağlayıcılar:** Ortak adapter arayüzü (`searchFlights`, `searchHotels`, `reprice`, `hold`, `book`, `getBooking`, `cancel`, `getRules`, `health`); şimdilik yalnız mock. Desteklenmeyen yetenek `unsupported` döner.
- **Rezervasyon:** Durum makinesi (DRAFT → … → FULFILLED), idempotency key, önce reprice → provizyon → sağlayıcı kesin onayı (PNR/voucher) → tahsilat; hata yollarında outbox/saga ile telafi kuyruğu.
- **Ödeme:** Hosted fields / hosted checkout mantığı; kart verisi sunucudan geçmez; şimdilik sandbox.
- **Fırsat puanı:** 30 günlük medyan referans (≥10 gözlem, ≥5 gün); referans yoksa "güncel teklif", uydurma eski fiyat yok.
- **Gözlemlenebilirlik:** OpenTelemetry (Aşama 5), audit event her geçişte.

### Agent sorumlulukları

| Agent               | Kapsam                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| orkestrator         | OpenAPI sahipliği, uyum denetimi, sıralama, günlük durum özeti                                     |
| backend-arama       | Search, ProviderAdapters, CanonicalCatalog, OfferNormalization, DealScoring                        |
| backend-rezervasyon | BookingOrchestrator, Payment, Refunds, Notifications, Audit, Identity                              |
| frontend-mobil      | Expo / React Native uygulaması                                                                     |
| hukuk-arastirma     | Acente modeli, tedarikçiler, ödeme kuruluşları, mevzuat (kod yazmaz)                               |
| tursab-arastirma    | TÜRSAB belgesi, 1618 ve acentalık modeli için ayrıntılı araştırma (kod yazmaz)                     |
| tasarim-ux          | Görsel dil, Türkçe metin rehberi ve kataloğu, UX ve erişilebilirlik incelemesi (iş mantığı yazmaz) |

## Hedef dizin ağacı

```
firsatmeydani/
├── .claude/agents/                 # 5 agent tanımı
├── .github/workflows/ci.yml
├── apps/
│   ├── api/                        # NestJS
│   │   ├── prisma/                 # şema + migration (Aşama 2)
│   │   └── src/
│   │       ├── config/  health/    # Aşama 1 ✔
│   │       ├── modules/
│   │       │   ├── search/  provider-adapters/  catalog/  normalization/  deal-scoring/   # Aşama 2–3
│   │       │   ├── booking/  payment/  refunds/  notifications/  audit/  identity/       # Aşama 4
│   │       │   └── backoffice/  analytics/                                               # Aşama 5
│   │       └── workers/            # BullMQ: telafi, outbox, bildirim
│   └── mobile/                     # Expo (Aşama 3)
├── packages/
│   ├── contracts/                  # openapi.yaml ✔
│   └── api-client/                 # şemadan üretilen TS istemcisi (Aşama 3)
├── docs/
└── docker-compose.yml
```

## Kritik açık kararlar

| #   | Karar                                                                               | Neden kritik                                                           | Sahibi       | Bloke ettiği   |
| --- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------ | -------------- |
| 1   | Hukuki satıcı/acente ve biletleme modeli (TÜRSAB, IATA/konsolidatör)                | Satış yetkisi olmadan canlı satış açılamaz                             | Uğur + hukuk | Canlıya geçiş  |
| 2   | İlk gerçek uçuş ve otel envanter sağlayıcıları                                      | Adapter yetenekleri (hold var mı, reprice kuralı) buna göre şekillenir | Uğur         | Gerçek adapter |
| 3   | Ödeme kuruluşu, tahsilat ve mutabakat modeli                                        | Provizyon/capture desteği durum makinesinin dalını belirler            | Uğur         | Gerçek ödeme   |
| 4   | Marka kimliği, dil/para birimleri, barındırma                                       | Barındırma bölgesi KVKK ve dağıtım runbook'unu etkiler                 | Uğur         | Aşama 5        |
| 5   | Çağrı merkezi, iptal/iade SLA                                                       | Backoffice kuyruk ve bildirim kuralları                                | Uğur         | Aşama 5        |
| 6   | Frontend platformu (karara bağlandı: Expo + react-native-web ile iOS, Android, web) | Aşama 3 kapsamını ve iş yükünü değiştirir                              | Uğur         | Aşama 3        |

**Uğur kararları (21.12.2026):**

- **Logo:** Logo v2 · 3 "Kesişim" (turkuaz kare + safran daire; `docs/tasarim/logo-v2/kesisim`). Uygulamaya çalışma logosu olarak işlendi. Not: iki örtüşen şekil Mastercard'ı çağrıştırabilir; tescilde ayırt edicilik en zayıf konsept bu, TÜRKPATENT taraması özellikle gerekli.
- **Marka:** A (Meydan) + C (Bilet) birleşimi. Ad tescili için TÜRKPATENT taraması (sınıf 35 ve 39) ve profesyonel tasarımcı çizimi kesinleşmeden önce gerekli. Öneriler: https://claude.ai/artifact/8Fa6nP6wvCKeDhu2jKT7z6
- **Para biçimi:** "1.234.567,00 TL" (binlik nokta, ondalık virgül, her zaman iki ondalık, "TL" sonda).
- **Fırsat etiketi:** "Son 30 günün referans fiyatından X TL düşük" ifadesi kalır; yüzde indirim yazılmaz.
- **Kullanılabilirlik testi planı:** `docs/tasarim/KULLANILABILIRLIK_TESTI_PLANI.md` onaylandı.
- **Parola:** en az 10 karakter (ASVS önerisi 12).
- #4'te açık kalan: barındırma.

Öneri (#6): Expo + `react-native-web` ile tek kod tabanından iOS, Android ve responsive web. SEO gerekirse ileride ayrı bir Next.js vitrin eklenir.

## Uygulama planı

| Aşama | İçerik                                                                                         | Agent               | Durum                      |
| ----- | ---------------------------------------------------------------------------------------------- | ------------------- | -------------------------- |
| 1     | Monorepo, README, Docker Compose, PostgreSQL, Redis, lint/test/CI, örnek env                   | orkestrator         | **Tamam**                  |
| 2     | Kanonik model + Prisma migration, adapter sözleşmesi, uçuş/otel mock API, OpenAPI arama uçları | backend-arama       | **Tamam**                  |
| 3     | Expo uygulaması: arama, filtre, teklif detayı, fırsat vitrini (Türkçe)                         | frontend-mobil      | **Tamam**                  |
| 4     | Durum makinesi, sandbox ödeme, webhook HMAC, iptal/iade, e-posta mock                          | backend-rezervasyon | **Tamam**                  |
| 5     | Backoffice, audit, OpenTelemetry, e2e, dağıtım runbook'u                                       | tümü                | Üretim dağıtımı onay ister |

Paralel iş: hukuk-arastirma agent'ı Aşama 2'den itibaren açık kararlar 1–3 ve 5 için araştırma notu üretebilir.
