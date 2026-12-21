/**
 * E-posta şablonları (Türkçe, düz metin). Test sürümü: e-posta gönderilmez, yalnız Notification tablosuna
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
  | 'UNDER_REVIEW'
  | 'REQUEST_UPDATED';

export interface TemplateVars {
  name: string;
  bookingId: string;
  /** Güzergâh/konaklama özeti, ör. "IST → AYT, 15 Oca 2027, 1 yetişkin". */
  summary: string;
  product: 'FLIGHT' | 'HOTEL';
  reference?: string | null;
  amount?: string;
}

/**
 * Metin kuralları: docs/tasarim/METIN_REHBERI.md §6–8. "Kesinleşti" yalnız sağlayıcı kesin onayında;
 * provizyon aşamasında "ödeme alındı" denmez; "mock" yerine "test verisi"; konu = durum + özet.
 */
const codeLabel = (v: TemplateVars) =>
  v.product === 'FLIGHT' ? 'Rezervasyon kodu (PNR)' : 'Konaklama belgesi (voucher) kodu';
const tracking = 'Durumu uygulamada “Rezervasyonlarım” bölümünden izleyebilirsiniz.';

const FOOTER =
  '\n\n— Fırsatmeydanı\nBu ileti test sürümünde üretilmiştir (test verisi, gerçek satış yok); e-posta olarak gönderilmemiştir.\nKVKK ve iletişim bilgileri: hukuki inceleme sonrası eklenecektir.';

export const TEMPLATES: Record<TemplateId, (v: TemplateVars) => { subject: string; body: string }> =
  {
    BOOKING_CONFIRMED: (v) => ({
      subject: `Rezervasyonunuz kesinleşti: ${v.summary}`,
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonunuz sağlayıcı tarafından kesinleşti.\n${codeLabel(v)}: ${v.reference}\nToplam (vergi ve servis bedeli dahil): ${v.amount}\nİşlem no: ${v.bookingId}\n\n${tracking}`,
    }),
    E_TICKET_ISSUED: (v) => ({
      subject:
        v.product === 'FLIGHT'
          ? `E-biletiniz hazır: ${v.summary}`
          : `Konaklama belgeniz (voucher) hazır: ${v.summary}`,
      body: `Merhaba ${v.name},\n\n${v.summary} için ${v.product === 'FLIGHT' ? 'e-biletiniz' : 'konaklama belgeniz (voucher)'} hazır.\n${codeLabel(v)}: ${v.reference}\nTahsil edilen tutar: ${v.amount}\nİşlem no: ${v.bookingId}`,
    }),
    PAYMENT_FAILED: (v) => ({
      subject: `Ödeme tamamlanamadı: ${v.summary}`,
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonu için ödeme tamamlanamadı. Kartınızdan tutar çekilmedi; ödeme süresi dolmadan tekrar deneyebilirsiniz.\nİşlem no: ${v.bookingId}`,
    }),
    BOOKING_FAILED: (v) => ({
      subject: `Rezervasyon oluşturulamadı: ${v.summary}`,
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonu sağlayıcıda oluşturulamadı; rezervasyonunuz kesinleşmedi. Provizyon alındıysa serbest bırakılacak, tutar tahsil edildiyse tamamı iade edilecek.\nİşlem no: ${v.bookingId}`,
    }),
    REFUND_ISSUED: (v) => ({
      subject: `İade tamamlandı: ${v.summary}`,
      body: `Merhaba ${v.name},\n\n${v.summary} için ${v.amount} tutarındaki iade tamamlandı veya provizyon serbest bırakıldı. Tutarın kartınıza yansıması bankanıza göre birkaç iş günü sürebilir.\nİşlem no: ${v.bookingId}`,
    }),
    BOOKING_EXPIRED: (v) => ({
      subject: `Ödeme süresi doldu: ${v.summary}`,
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonu için ödeme süresi doldu; rezervasyon tamamlanmadı. Dilerseniz yeniden arama yapabilirsiniz.\nİşlem no: ${v.bookingId}`,
    }),
    CANCELLATION_RECEIVED: (v) => ({
      subject: `Talebiniz alındı: ${v.summary}`,
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonu için iptal veya değişiklik talebiniz alındı. Talep, iptalin gerçekleştiği anlamına gelmez; sonucu e-posta ile bildireceğiz.\nİşlem no: ${v.bookingId}`,
    }),
    BOOKING_CANCELLED: (v) => ({
      subject: `Rezervasyonunuz iptal edildi: ${v.summary}`,
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonunuz iptal edildi.${v.amount ? ` İade tutarı: ${v.amount}.` : ''}\nİşlem no: ${v.bookingId}`,
    }),
    UNDER_REVIEW: (v) => ({
      subject: `İşleminiz inceleniyor: ${v.summary}`,
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonunuzla ilgili işlem ekibimiz tarafından inceleniyor. Sonucu e-posta ile bildireceğiz.\nİşlem no: ${v.bookingId}\n\n${tracking}`,
    }),
    REQUEST_UPDATED: (v) => ({
      subject: `Talebinizin durumu güncellendi: ${v.summary}`,
      body: `Merhaba ${v.name},\n\n${v.summary} rezervasyonu için iptal/değişiklik talebinizin durumu güncellendi.\nİşlem no: ${v.bookingId}\n\n${tracking}`,
    }),
  };

export function render(id: TemplateId, v: TemplateVars): { subject: string; body: string } {
  const t = TEMPLATES[id](v);
  return { subject: t.subject, body: t.body + FOOTER };
}

/** Hesap (rezervasyona bağlı olmayan) bildirimleri. */
export type AccountTemplateId = 'PASSWORD_RESET' | 'PASSWORD_CHANGED';

export interface AccountTemplateVars {
  name: string;
  /** Yalnız PASSWORD_RESET: tek kullanımlık bağlantı. */
  link?: string;
  /** Bağlantının geçerlilik süresi (dk). */
  validMinutes?: number;
}

const notYou =
  'Bu işlemi siz yapmadıysanız bu iletiyi dikkate almayın; parolanız değişmez. Şüpheli bir durum görürseniz destek ekibimize yazın.';

export const ACCOUNT_TEMPLATES: Record<
  AccountTemplateId,
  (v: AccountTemplateVars) => { subject: string; body: string }
> = {
  PASSWORD_RESET: (v) => ({
    subject: 'Parola sıfırlama bağlantınız',
    body: `Merhaba ${v.name},\n\nParolanızı sıfırlamak için aşağıdaki bağlantıyı kullanın. Bağlantı ${v.validMinutes ?? 30} dakika geçerlidir ve yalnız bir kez kullanılabilir.\n\n${v.link ?? ''}\n\n${notYou}`,
  }),
  PASSWORD_CHANGED: (v) => ({
    subject: 'Parolanız değiştirildi',
    body: `Merhaba ${v.name},\n\nHesabınızın parolası değiştirildi ve tüm cihazlardaki oturumlarınız kapatıldı. Yeni parolanızla yeniden giriş yapabilirsiniz.\n\nBu değişikliği siz yapmadıysanız hemen “Parolamı unuttum” ile yeni bir parola belirleyin ve destek ekibimize yazın.`,
  }),
};

export function renderAccount(
  id: AccountTemplateId,
  v: AccountTemplateVars,
): { subject: string; body: string } {
  const t = ACCOUNT_TEMPLATES[id](v);
  return { subject: t.subject, body: t.body + FOOTER };
}

/** 123456 kuruş → "1.234,56 TL" */
export function formatTry(amountMinor: number): string {
  const lira = Math.floor(amountMinor / 100);
  const kurus = String(amountMinor % 100).padStart(2, '0');
  return `${lira.toLocaleString('tr-TR')},${kurus} TL`;
}
