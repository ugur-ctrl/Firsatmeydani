# Mimari ve algoritmalar v1.0

## Önerilen teknoloji
Next.js + TypeScript frontend; NestJS + TypeScript API; PostgreSQL; Redis cache/queue; BullMQ workers; OpenTelemetry; object storage; ödeme sağlayıcısı hosted fields / hosted checkout. Modüler monolit başlangıç, ileride servis ayrımı. API sözleşmeleri OpenAPI ile versiyonlanır.

## Modüller
Identity; Search; ProviderAdapters; CanonicalCatalog; OfferNormalization; DealScoring; Pricing; BookingOrchestrator; Payment; Refunds; Notifications; Backoffice; Analytics; Audit.

## Sağlayıcı adapter arayüzü
searchFlights(request), searchHotels(request), reprice(offerId), hold(offerId), book(holdId,travellers), getBooking(id), cancel(id), getRules(offerId), health(). Desteklenmeyen yetenek açıkça `unsupported` döner. API anahtarları yalnız sunucuda tutulur. Rate limit, retry/backoff, circuit breaker, timeout, tracing, provider-specific idempotency.

## Kanonik veri
Provider(id,type,status); FlightOffer(id,provider,route,segments,cabin,baggage,refundRules,base,taxes,fees,currency,expiresAt); Hotel(id,geo,amenities); RoomOffer(id,hotelId,provider,roomType,board,occupancy,cancellationPolicy,total,currency,expiresAt); PriceObservation(id,canonicalKey,provider,price,currency,observedAt,availability); Booking(id,userId,providerRef,status,total,currency); Payment(id,bookingId,pspRef,status,amount); Refund(id,bookingId,status,amount); Deal(id,offerRef,referencePrice,score,evidence,expiresAt); AuditEvent.

## Arama ve normalizasyon
1. Kullanıcı isteğini şemayla doğrula.
2. Yetkili sağlayıcılara paralel, zaman aşımlı arama gönder.
3. Yanıtları kanonik şemaya çevir; vergileri ve zorunlu ücretleri dahil et.
4. Aynı uçuşu segment+tarife+bagaj+iptal şartı bazında; aynı otel teklifini tesis+oda+pansiyon+iptal koşulu bazında eşleştir. Farklı koşulları tek teklif gibi gösterme.
5. Sonuçları toplam fiyat ve koşullarla sırala; stale sonuçları gizle veya yeniden doğrula.
6. Kaynak ve son doğrulama zamanını sakla.

## Fırsat puanı (taslak; üretimde kalibrasyon gerekir)
Yalnız aynı koşullardaki karşılaştırılabilir geçmiş fiyatlar ve aynı para birimi için:
reference = son 30 günün uygun fiyat gözlemlerinin medyanı (en az 10 gözlem ve 5 farklı gün); discount = max(0,(reference-current)/reference).
score = 100*(0.55*min(discount/0.40,1) + 0.20*availabilityConfidence + 0.15*priceFreshness + 0.10*policyQuality).
Fırsat etiketi için: discount>=0.10, score>=65, fiyat son 15 dk içinde teyit edilmiş, envanter mevcut, referans kanıtı mevcut. Bunlar başlangıç parametreleridir; operasyon verisine göre ayarlanır. Referans yoksa 'güncel teklif' göster; uydurma eski fiyat üretme. Kıyaslamalarda para birimi, vergiler, bagaj ve iade şartları eşitlenir.

## Rezervasyon durum makinesi
DRAFT -> REPRICING -> AWAITING_PAYMENT -> PAYMENT_AUTHORIZED -> BOOKING_PENDING -> CONFIRMED -> CAPTURED -> FULFILLED.
Hata: PRICE_CHANGED -> kullanıcı yeniden onayı; PAYMENT_FAILED -> FAILED; BOOKING_FAILED -> VOID_OR_REFUND_PENDING -> REFUNDED/REQUIRES_MANUAL_REVIEW.
Ödeme sağlayıcısı destekliyorsa önce provizyon, tedarikçi kesin onayından sonra tahsilat; desteklemiyorsa tahsilat sonrası başarısız rezervasyon telafisi. Her geçiş idempotent; webhook imzaları doğrulanır; PNR/voucher olmadan CONFIRMED yok. Uçuş/otel sağlayıcılarının farklı hold/book kuralları adapter düzeyinde ele alınır.

## Örnek sözde kod
```ts
async function checkout(offerId, customer, idempotencyKey) {
  const existing = await bookings.findByKey(idempotencyKey);
  if (existing) return existing;
  const offer = await provider.reprice(offerId);
  if (!offer.available) throw new Error('OFFER_UNAVAILABLE');
  const booking = await bookings.createPending(offer, customer, idempotencyKey);
  const auth = await payments.authorize(booking.total, booking.currency, booking.id);
  try {
    const confirmation = await provider.book(offer, customer, booking.id);
    if (!confirmation.confirmed || !confirmation.reference) throw new Error('BOOKING_NOT_CONFIRMED');
    await bookings.confirm(booking.id, confirmation.reference);
    await payments.capture(auth.id);
    return await bookings.get(booking.id);
  } catch (err) {
    await compensations.enqueue({ bookingId: booking.id, paymentAuthId: auth.id });
    throw err;
  }
}
```
Not: Bu akış kavramsaldır; dağıtık işlemde outbox/saga, webhook tekrarları, capture hataları ve manuel mutabakat gerektirir.

## Güvenlik
RBAC; MFA yönetici; PII encryption at rest; TLS; audit trail; webhook HMAC; secrets vault; WAF/rate limits; OWASP ASVS kontrolleri; yedekleme ve felaket kurtarma; veri saklama politikası. Kart verisini uygulama sunucusundan geçirme.

## Testler
Mock provider ile başarı, fiyat değişimi, stok tükenmesi, timeout, çift webhook, çift ödeme, başarısız booking, geç gelen onay, iade, para birimi dönüşümü, çocuk/bebek kuralları ve saat dilimi testleri. Canlı sağlayıcı erişimi olmadan prod satış açılmaz.
