# Rezervasyon durum makinesi (Aşama 4)

Tek tanım: `apps/api/src/modules/booking/state-machine.ts` (`TRANSITIONS`). Tabloda olmayan geçiş
`IllegalTransitionError` ile reddedilir; API'de `409 INVALID_BOOKING_STATE` olarak görünür. Tüm geçişler
`BookingTransitions.transition()` üzerinden yazılır ve aynı transaction'da:

1. Tablo + aktör denetimi (`staffOnly` kenarlar yalnız personel),
2. **PNR/voucher olmadan `CONFIRMED`/`CAPTURED`/`FULFILLED` yok** (kod denetimi + DB `CHECK booking_confirmed_requires_reference_chk`),
3. İyimser kilitli güncelleme (`version`; çakışmada `OptimisticLockError`, `txWithRetry` tüm transaction'ı yeniden dener),
4. `BookingTransition` (zaman çizelgesi; Türkçe not) + `AuditEvent` (`BOOKING_STATUS_CHANGED`),
5. Gerekirse `OutboxEvent` (yan etkiler: sağlayıcı book, tahsilat, telafi, bildirim).

## Diyagram

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> REPRICING
    DRAFT --> FAILED
    REPRICING --> AWAITING_PAYMENT: fiyat aynı
    REPRICING --> PRICE_CHANGED: fiyat değişti
    REPRICING --> FAILED: tükendi / sağlayıcı hatası
    PRICE_CHANGED --> AWAITING_PAYMENT: accept-price (açık onay)
    PRICE_CHANGED --> REPRICING: onay anında teyit eski
    PRICE_CHANGED --> EXPIRED
    PRICE_CHANGED --> CANCELLED
    AWAITING_PAYMENT --> PAYMENT_AUTHORIZED: payment.authorized
    AWAITING_PAYMENT --> BOOKING_PENDING: payment.captured (provizyonsuz)
    AWAITING_PAYMENT --> PAYMENT_FAILED: payment.failed
    AWAITING_PAYMENT --> REPRICING: ödeme oturumunda teyit > 15 dk
    AWAITING_PAYMENT --> EXPIRED: ödeme süresi doldu
    AWAITING_PAYMENT --> CANCELLED
    PAYMENT_FAILED --> AWAITING_PAYMENT: yeni ödeme oturumu
    PAYMENT_FAILED --> PAYMENT_AUTHORIZED
    PAYMENT_FAILED --> BOOKING_PENDING
    PAYMENT_FAILED --> EXPIRED
    PAYMENT_FAILED --> CANCELLED
    PAYMENT_AUTHORIZED --> BOOKING_PENDING
    PAYMENT_AUTHORIZED --> VOID_OR_REFUND_PENDING
    PAYMENT_AUTHORIZED --> REQUIRES_MANUAL_REVIEW
    BOOKING_PENDING --> CONFIRMED: PNR/voucher
    BOOKING_PENDING --> BOOKING_FAILED: sağlayıcı reddi
    BOOKING_PENDING --> REQUIRES_MANUAL_REVIEW: sonuç belirsiz
    CONFIRMED --> CAPTURED: tahsilat
    CONFIRMED --> REQUIRES_MANUAL_REVIEW: tahsilat reddi / dead-letter
    CAPTURED --> FULFILLED: e-bilet/voucher bildirimi
    CAPTURED --> CANCELLATION_REQUESTED
    FULFILLED --> CANCELLATION_REQUESTED
    BOOKING_FAILED --> VOID_OR_REFUND_PENDING: telafi
    VOID_OR_REFUND_PENDING --> REFUNDED
    VOID_OR_REFUND_PENDING --> REQUIRES_MANUAL_REVIEW
    CANCELLATION_REQUESTED --> VOID_OR_REFUND_PENDING: iade tutarı > 0
    CANCELLATION_REQUESTED --> CANCELLED: iade yok
    CANCELLATION_REQUESTED --> CAPTURED: sağlayıcı reddetti
    CANCELLATION_REQUESTED --> FULFILLED: sağlayıcı reddetti
    REQUIRES_MANUAL_REVIEW --> CONFIRMED: personel
    REQUIRES_MANUAL_REVIEW --> CAPTURED: personel
    REQUIRES_MANUAL_REVIEW --> FULFILLED: personel
    REQUIRES_MANUAL_REVIEW --> VOID_OR_REFUND_PENDING: personel
    REQUIRES_MANUAL_REVIEW --> REFUNDED: personel
    REQUIRES_MANUAL_REVIEW --> CANCELLED: personel
    REQUIRES_MANUAL_REVIEW --> FAILED: personel
    REFUNDED --> [*]
    CANCELLED --> [*]
    FAILED --> [*]
    EXPIRED --> [*]
```

`CAPTURED`, `FULFILLED`, `CONFIRMED` ve `CANCELLATION_REQUESTED` ayrıca personel olmadan da `REQUIRES_MANUAL_REVIEW`'a
düşebilir (dead-letter, sağlayıcı iptal hatası). `isConfirmed` yalnız `CONFIRMED|CAPTURED|FULFILLED` ve
`providerReference` doluyken `true`'dur.

## Ödeme akış dalları (`Booking.paymentFlow`)

Ödeme kuruluşunun provizyon desteği belirsiz (bkz. `docs/arastirma/00_OZET_VE_KARARLAR.md` §3). Sandbox adapter iki
kipi de destekler (`SANDBOX_PAYMENT_FLOW`); rezervasyon oluşturulduğu andaki kip kayda yazılır.

| Adım              | AUTHORIZE_THEN_CAPTURE                                                   | CAPTURE_THEN_COMPENSATE                                       |
| ----------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| Checkout başarılı | `payment.authorized` → PAYMENT_AUTHORIZED → BOOKING_PENDING              | `payment.captured` → BOOKING_PENDING (paymentStatus=CAPTURED) |
| Sağlayıcı onayı   | CONFIRMED → `payment.capture` işi → CAPTURED                             | CONFIRMED → CAPTURED (ek çağrı yok)                           |
| Sağlayıcı reddi   | BOOKING_FAILED → VOID_OR_REFUND_PENDING → **void** → REFUNDED (`VOIDED`) | BOOKING_FAILED → VOID_OR_REFUND_PENDING → **iade** → REFUNDED |

Sıra: **önce reprice → provizyon (veya tahsilat) → sağlayıcı kesin onayı (PNR/voucher) → tahsilat.**

## Akış ayrıntıları

- **createBooking:** teklif yüklenir, yolcu bileşimi/yaş/pasaport/TC kimlik doğrulanır, DRAFT → REPRICING,
  `OffersService.reprice`. Fiyat aynıysa (sağlayıcı destekliyorsa en iyi çabayla `hold` alınır) AWAITING_PAYMENT ve
  `expiresAt = min(şimdi + BOOKING_PAYMENT_WINDOW_MINUTES, hold bitişi)`. Fiyat değiştiyse PRICE_CHANGED (`priceChange`).
  Tükendi → FAILED + `409 OFFER_SOLD_OUT`; sağlayıcı hatası/zaman aşımı → FAILED + `503 PROVIDER_UNAVAILABLE`.
- **accept-price:** yalnız PRICE_CHANGED. `acceptedTotal` güncel tutarla eşleşmezse `409 PRICE_CHANGED_AGAIN`.
  Teyit 15 dk'dan eskiyse yeniden fiyatlanır; yine değiştiyse `409 PRICE_CHANGED_AGAIN`.
- **payment-session:** AWAITING_PAYMENT veya PAYMENT_FAILED (yeniden deneme). Teyit 15 dk'dan eskiyse sunucu yeniden
  fiyatlar ve `409 PRICE_REVALIDATION_REQUIRED` döner (gövdede `bookingStatus`). Süre dolmuşsa EXPIRED + `409 BOOKING_EXPIRED`.
  Her oturum için `Payment` kaydı (PENDING) açılır.
- **Webhook:** bkz. aşağıdaki "Webhook" bölümü. Ödeme rezervasyona yalnız rezervasyon ödenebilirken ve olay
  `expiresAt`'ten önce gerçekleşmişse bağlanır (`primary = true`); aksi halde (çift ödeme, süresi dolmuş/iptal edilmiş
  rezervasyon, tutar uyuşmazlığı) ödeme otomatik telafi kuyruğuna (`payment.compensate`) girer.
- **book (outbox `booking.provider_book`):** `bookAttemptedAt` önce yazılır; `book` idempotency anahtarı `bk:<id>:book`.
  - CONFIRMED + referans → CONFIRMED (+ BOOKING_CONFIRMED e-postası) → tahsilat.
  - PENDING + referans → **geç onay**: `booking.provider_poll` her `PROVIDER_POLL_INTERVAL_MS`'de `getBooking`;
    `PROVIDER_POLL_MAX` kontrolde onay gelmezse REQUIRES_MANUAL_REVIEW.
  - FAILED / `unsupported` / UNAVAILABLE / BAD_REQUEST / NOT_FOUND → BOOKING_FAILED → telafi.
  - CIRCUIT_OPEN / RATE_LIMITED (istek gitmedi) → `bookAttemptedAt` geri alınır, outbox geri çekilmeyle yeniden dener.
  - TIMEOUT / ABORTED / geçersiz yanıt → **sonuç belirsiz**: otomatik tekrar yok, REQUIRES_MANUAL_REVIEW (ödeme provizyonda
    kalır; mutabakat personelde). Önceki deneme sonuçsuz kalmışsa (süreç çöktü) de aynı.
- **Tahsilat (`payment.capture`):** PSP geçici hatasında yeniden denenir (6 deneme); kesin ret (ör. provizyon süresi doldu)
  → REQUIRES_MANUAL_REVIEW (sağlayıcıda kesin kayıt var, tahsilat yok: personel karar verir).
- **FULFILLED (`booking.fulfill`):** E_TICKET_ISSUED bildirimi kaydedilir ve aynı transaction'da FULFILLED olur.
- **Süre dolması:** `ExpirySweeper` (BullMQ sürücüsünde 30 sn'de bir) AWAITING_PAYMENT/PRICE_CHANGED/PAYMENT_FAILED
  durumlarındaki süresi geçmiş rezervasyonları EXPIRED yapar, açık oturumları kapatır, BOOKING_EXPIRED bildirimi kuyruğa alır.
- **İptal/iade:** ödeme öncesi CANCEL → doğrudan CANCELLED. CAPTURED/FULFILLED'da CANCEL → CANCELLATION_REQUESTED →
  `booking.provider_cancel` (asla otomatik tekrarlanmaz; hata → REQUIRES_MANUAL_REVIEW). Sağlayıcının iade edilebilir oranı
  tahsil edilen TL tutara uygulanır (`floor(total × refundable / providerTotal)`, kur farkı yok) → iade varsa
  VOID_OR_REFUND_PENDING → REFUNDED (`PARTIALLY_REFUNDED` olabilir), yoksa CANCELLED. Sağlayıcı reddederse önceki duruma
  döner. CHANGE talebi yalnız kayıt (IN_REVIEW) açar; işleme Aşama 5 backoffice'te.

## Idempotency

`Idempotency-Key` (UUID) + istek özeti (işlem, kimlik, kanonik JSON gövde) `IdempotencyRecord`'da 24 saat saklanır.
Aynı anahtar + aynı gövde → kayıtlı yanıt (`createBooking` tekrarında `200`, `Idempotent-Replayed: true`), farklı gövde →
`422 IDEMPOTENCY_KEY_REUSED`, eşzamanlı aynı anahtar → `IN_PROGRESS` satırı kilit → `409 IDEMPOTENCY_KEY_IN_PROGRESS`.
İşlem hata verirse kayıt silinir (aynı anahtarla tekrar denenebilir). 60 sn'den eski IN_PROGRESS sahipsiz sayılır.
Yanıt gövdesi şifreli saklanır (misafir jetonu içerebilir). Rezervasyona bağlı uçlarda yetki denetimi idempotency'den önce yapılır.

## Webhook

`POST /v1/webhooks/payments/sandbox`, `X-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, "t.gövde")>`, ham gövde üzerinden,
±5 dk tolerans, sabit zamanlı karşılaştırma, birden çok `v1` (sır rotasyonu). İmza ayrıştırmadan önce doğrulanır.
`(provider, eventId)` tekil: tekrar gelen olay hiçbir şey yapmaz (204). Olay kaydı ve tüm etkileri tek transaction'dadır.
Ödeme kaydı durumu yalnız ileri gider: `captured` sonra gelen `authorized` yok sayılır (`OUT_OF_ORDER_IGNORED`);
provizyon akışında `captured` önce gelirse ödeme tahsil edilmiş sayılır ve ayrı tahsilat çağrısı yapılmaz.

## Outbox ve saga

- Yan etkiler `OutboxEvent` olarak durum geçişiyle aynı transaction'da yazılır.
- `OutboxProcessor.processOne` olayı koşullu güncellemeyle talep eder (PENDING → PROCESSING), işler; sonuç DONE,
  yeniden planlama (poll), yeniden deneme (`RetryableError`, üstel geri çekilme 1 sn → 5 dk) veya DEAD.
- DEAD (dead-letter) → `OUTBOX_DEAD_LETTER` audit + rezervasyon REQUIRES_MANUAL_REVIEW (bildirim olayları hariç).
- 5 dk'dan uzun PROCESSING kalan olay yeniden kuyruğa alınır; adımlar tekrar çalıştırmaya dayanıklıdır
  (book için `bookAttemptedAt` koruması, PSP çağrılarında idempotency anahtarı, iade kimliği olay kimliğinden türetilir).
- Taşıma: `BullOutboxDriver` (Redis/BullMQ kuyrukları `booking-saga`, `payments`, `compensation`, `notifications`;
  aktarıcı `OUTBOX_POLL_MS`'de bir). `RUN_WORKERS_IN_API=true` ise API sürecinde, `false` ise yalnız ayrı işçi
  sürecinde (`src/worker.ts`; API outbox'a yazar). Kuyruk öneki `QUEUE_PREFIX`. Testlerde `SyncOutboxDriver.drain()`.
- **Manuel mutabakat kuyruğu:** `status = REQUIRES_MANUAL_REVIEW` rezervasyonlar + `AuditEvent` (`MANUAL_REVIEW_NEEDED`,
  `OUTBOX_DEAD_LETTER`) + `outbox_event.status = 'DEAD'`. Backoffice: `GET /v1/admin/manual-review`.

## Personel çözümü ve iade onayı (Aşama 5a)

`POST /v1/admin/bookings/{id}/resolution` (OPERATIONS, ADMIN; MFA'lı oturum) `staffOnly` kenarları zorunlu gerekçe
ile işletir. Geçiş aktörü `STAFF:<kullanıcı>`, gerekçe (PII maskeli) `STAFF_RESOLUTION` denetim kaydında; müşteri
zaman çizelgesinde standart not görünür. Para güvenliği kuralları:

| Hedef                               | Koşul                                                                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `CONFIRMED`                         | Sağlayıcıda doğrulanmış PNR/voucher (`providerReference`) + provizyonu/tahsilatı duran ödeme; ardından normal tahsilat adımı |
| `CAPTURED` / `FULFILLED`            | PNR var ve asıl ödeme gerçekten tahsil edilmiş                                                                               |
| `VOID_OR_REFUND_PENDING`            | Tutulan para var; telafi (provizyon iptali veya iade) outbox'a yazılır → `REFUNDED`                                          |
| `REFUNDED` / `CANCELLED` / `FAILED` | Ödeme kuruluşunda tutulan/bekleyen para yok (aksi `409 MONEY_STILL_HELD`)                                                    |

İyimser kilit: istek `expectedVersion` taşırsa ve rezervasyon değişmişse `409 BOOKING_VERSION_CONFLICT`.

Personel iadesi (iyi niyet, hizmet aksaması vb.): `AWAITING_APPROVAL` → FINANCE/ADMIN onayı (talep eden onaylayamaz,
`refund_four_eyes_chk`) → `PENDING` + `payment.compensate` outbox olayı → sandbox iade → `SUCCEEDED`/`FAILED`.
Ret `REJECTED` (para hareketi yok). Kısmi iade rezervasyon durumunu değiştirmez.

## Test kapsamı

`apps/api/test/booking.e2e.spec.ts` (Docker'sız) ve `booking.integration.spec.ts` (PostgreSQL + Redis + BullMQ):
başarı (iki ödeme kipi), fiyat değişimi + onay + PRICE_CHANGED_AGAIN, 15 dk revalidasyon, stok tükenmesi, sağlayıcı
zaman aşımı (reprice ve book), çift/sıra dışı webhook, geçersiz/eskimiş imza, çift ödeme (aynı/farklı anahtar), eşzamanlı
anahtar, başarısız booking → void/iade, tahsilat hatası → dead-letter, geç onay (başarılı ve zaman aşımı), süre dolması +
geç provizyon, iptal/iade (senkron ve webhook'lu), izinsiz geçiş, IDOR, PII'nin DB'de şifreli olduğu, CHECK kısıtı.
Aşama 5a: `admin.e2e.spec.ts` (personel çözümü, gerekçe zorunluluğu, dört göz iade, talep kararları, mutabakat),
`worker.integration.spec.ts` (ayrı işçi süreciyle uçtan uca saga), denetim kaydı değiştirilemezliği.
