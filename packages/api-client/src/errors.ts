import type { components } from './generated/schema';

export type Problem = components['schemas']['Problem'];

/** Ağ katmanında (yanıt hiç gelmeden) oluşan hatanın makine kodu. */
export const NETWORK_ERROR = 'NETWORK_ERROR';

/**
 * API'den gelen RFC 9457 problem+json yanıtını veya ağ hatasını taşır.
 * `title`/`detail`/`errors[].message` sunucudan Türkçe gelir; istemci bunları doğrudan gösterebilir.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly problem: Problem | null;

  constructor(status: number, problem: Problem | null, fallbackMessage?: string) {
    super(problem?.detail ?? problem?.title ?? fallbackMessage ?? `HTTP ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.problem = problem;
    this.code = problem?.code ?? (status === 0 ? NETWORK_ERROR : `HTTP_${status}`);
  }

  /** Yanıt hiç alınamadı (çevrimdışı, DNS, CORS, zaman aşımı). */
  get isNetworkError(): boolean {
    return this.status === 0;
  }

  /** Aynı isteğin (aynı Idempotency-Key ile) güvenle tekrar denenebileceği durumlar. */
  get isRetryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 502;
  }
}

export function isProblem(value: unknown): value is Problem {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { title?: unknown }).title === 'string' &&
    typeof (value as { status?: unknown }).status === 'number'
  );
}
