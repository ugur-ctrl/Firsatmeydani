/**
 * E-posta şablonları (Türkçe, düz metin). MOCK: e-posta gönderilmez, yalnız Notification tablosuna
 * `mock: true` ile kaydedilir. Hukuki bilgilendirme metinleri (mesafeli satış, KVKK) hukukla netleşecek.
 */
export type TemplateId =
  | 'BOOKING_CONFIRMED'
  | 'E_TICKET_ISSUED'
  | 'PAYMENT_FAILED'
  | 'BOOKING_FAILED'
  | 'REFUND_ISSUED'
  | 'BOOKING_EXPIRED'
  | 'CANCELLATION_RECEIVED'
  | 'BOOKING_CANCELLED'
  | 'UNDER_REVIEW';

export interface TemplateVars {
  name: string;
  bookingId: string;
  summary: string;
  reference?: string | null;
  amount?: string;
}

const FOOTER =
  '\n\n— Fırsatmeydanı\nBu ileti test ortamında üretilmiştir (sağlayıcı ve ödeme simülasyonu); gerçek bir satış değildir.';

export const TEMPLATES: Record<TemplateId, (v: TemplateVars) => { subject: string; body: string }> =
  {
    BOOKING_CONFIRMED: (v) => ({
      subject: `Rezervasyonunuz kesinleşti (${v.reference})`,
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonunuz sağlayıcı tarafından kesinleştirildi.\nRezervasyon kodu (PNR/voucher): ${v.reference}\nRezervasyon numarası: ${v.bookingId}`,
    }),
    E_TICKET_ISSUED: (v) => ({
      subject: `E-bilet / voucher: ${v.reference}`,
      body: `Merhaba ${v.name},\n\n${v.summary} için e-bilet/voucher bilgileriniz:\nKod: ${v.reference}\nÖdenen tutar: ${v.amount}\nİyi yolculuklar dileriz.`,
    }),
    PAYMENT_FAILED: (v) => ({
      subject: 'Ödemeniz tamamlanamadı',
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonu için ödemeniz tamamlanamadı. Ödeme süresi dolmadan tekrar deneyebilirsiniz.\nRezervasyon numarası: ${v.bookingId}`,
    }),
    BOOKING_FAILED: (v) => ({
      subject: 'Rezervasyonunuz oluşturulamadı',
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonu sağlayıcıda oluşturulamadı. Ödemeniz otomatik olarak iptal/iade edilecek.\nRezervasyon numarası: ${v.bookingId}`,
    }),
    REFUND_ISSUED: (v) => ({
      subject: 'İade/iptal işleminiz tamamlandı',
      body: `Merhaba ${v.name},\n\n${v.summary} için ${v.amount} tutarındaki ödemeniz iptal/iade edildi. Tutarın kartınıza yansıması bankanıza göre birkaç iş günü sürebilir.\nRezervasyon numarası: ${v.bookingId}`,
    }),
    BOOKING_EXPIRED: (v) => ({
      subject: 'Ödeme süreniz doldu',
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonu için ödeme süresi doldu ve rezervasyon düştü. Dilerseniz yeniden arama yapabilirsiniz.`,
    }),
    CANCELLATION_RECEIVED: (v) => ({
      subject: 'İptal/değişiklik talebiniz alındı',
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonu için talebiniz alındı. Sonucu size e-posta ile bildireceğiz.\nRezervasyon numarası: ${v.bookingId}`,
    }),
    BOOKING_CANCELLED: (v) => ({
      subject: 'Rezervasyonunuz iptal edildi',
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonunuz iptal edildi.${v.amount ? ` İade tutarı: ${v.amount}.` : ''}\nRezervasyon numarası: ${v.bookingId}`,
    }),
    UNDER_REVIEW: (v) => ({
      subject: 'İşleminiz inceleniyor',
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonunuzla ilgili işlem ekibimiz tarafından inceleniyor. En kısa sürede size dönüş yapacağız.\nRezervasyon numarası: ${v.bookingId}`,
    }),
  };

export function render(id: TemplateId, v: TemplateVars): { subject: string; body: string } {
  const t = TEMPLATES[id](v);
  return { subject: t.subject, body: t.body + FOOTER };
}

/** 123456 kuruş → "1.234,56 TL" */
export function formatTry(amountMinor: number): string {
  const lira = Math.floor(amountMinor / 100);
  const kurus = String(amountMinor % 100).padStart(2, '0');
  return `${lira.toLocaleString('tr-TR')},${kurus} TL`;
}
