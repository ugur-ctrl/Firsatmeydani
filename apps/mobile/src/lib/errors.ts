import { ApiError } from '@firsatmeydani/api-client';
import { tr } from '@/i18n/tr';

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
      tr.errors.byCode[err.code] ??
      tr.errors.byStatus[err.status] ??
      tr.errors.unexpected;
    return { title, details, code: err.code, retryable: err.isRetryable };
  }
  return {
    title: tr.errors.unexpected,
    details: [],
    code: 'UNKNOWN',
    retryable: true,
  };
}

export function userMessage(err: unknown): string {
  const e = toUserError(err);
  return [e.title, ...e.details].join('\n');
}
