import { ApiError } from '@firsatmeydani/api-client';

/** Sunucu Türkçe başlık göndermediğinde kullanılan yedek mesajlar (makine koduna göre). */
const CODE_MESSAGES: Record<string, string> = {
  NETWORK_ERROR:
    'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.',
  ALL_PROVIDERS_FAILED:
    'Şu anda hiçbir sağlayıcıdan yanıt alınamadı. Birkaç dakika sonra tekrar deneyin.',
  OFFER_NOT_FOUND: 'Bu teklif artık bulunamıyor. Lütfen yeniden arama yapın.',
  OFFER_SOLD_OUT: 'Bu teklif için yer kalmadı. Lütfen başka bir seçenek seçin.',
  PRICE_CHANGED_AGAIN: 'Fiyat yeniden değişti. Lütfen yeni tutarı kontrol edip tekrar onaylayın.',
  PRICE_REVALIDATION_REQUIRED:
    'Fiyat teyidinin süresi doldu. Güncel fiyatın teyidi için rezervasyonu yeniden başlatın.',
  IDEMPOTENCY_KEY_REUSED: 'Aynı işlem farklı bilgilerle tekrarlandı. Lütfen sayfayı yenileyin.',
  UNAUTHORIZED: 'Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.',
};

const STATUS_MESSAGES: Record<number, string> = {
  401: 'Bu işlem için giriş yapmanız gerekiyor.',
  404: 'Aradığınız kayıt bulunamadı.',
  409: 'İşlem şu anki durumla çakışıyor. Lütfen sayfayı yenileyin.',
  422: 'Girilen bilgiler doğrulanamadı.',
  429: 'Çok fazla istek gönderildi. Lütfen biraz bekleyip tekrar deneyin.',
  503: 'Hizmet geçici olarak kullanılamıyor. Lütfen tekrar deneyin.',
};

export interface UserFacingError {
  title: string;
  /** Alan bazlı doğrulama mesajları (problem+json `errors[].message`) */
  details: string[];
  code: string;
  retryable: boolean;
}

/**
 * Her hatayı kullanıcıya gösterilecek Türkçe metne çevirir. Öncelik: problem+json `errors[].message`,
 * `detail`, `title`; yoksa makine koduna/HTTP durumuna göre yedek metin.
 */
export function toUserError(err: unknown): UserFacingError {
  if (err instanceof ApiError) {
    const p = err.problem;
    const details = (p?.errors ?? []).map((e) => e.message).filter(Boolean);
    const title =
      p?.detail ??
      p?.title ??
      CODE_MESSAGES[err.code] ??
      STATUS_MESSAGES[err.status] ??
      'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.';
    return { title, details, code: err.code, retryable: err.isRetryable };
  }
  return {
    title: 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.',
    details: [],
    code: 'UNKNOWN',
    retryable: true,
  };
}

export function userMessage(err: unknown): string {
  const e = toUserError(err);
  return [e.title, ...e.details].join('\n');
}
