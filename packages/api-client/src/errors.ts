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
  /** Problem gövdesindeki ya da `X-Request-Id` başlığındaki istek kimliği (destek için gösterilir). */
  readonly requestId: string | null;
  /** 429/503 yanıtındaki `Retry-After` (saniye); yoksa null. */
  readonly retryAfterSeconds: number | null;

  constructor(
    status: number,
    problem: Problem | null,
    fallbackMessage?: string,
    meta: { requestId?: string | null; retryAfterSeconds?: number | null } = {},
  ) {
    super(problem?.detail ?? problem?.title ?? fallbackMessage ?? `HTTP ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.problem = problem;
    this.code = problem?.code ?? (status === 0 ? NETWORK_ERROR : `HTTP_${status}`);
    this.requestId = problem?.requestId ?? meta.requestId ?? null;
    this.retryAfterSeconds = meta.retryAfterSeconds ?? null;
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

/**
 * `Retry-After` başlığını saniyeye çevirir (RFC 9110: saniye sayısı ya da HTTP tarihi). Geçersizse null.
 */
export function parseRetryAfter(
  value: string | null | undefined,
  now: number = Date.now(),
): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const at = Date.parse(trimmed);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.ceil((at - now) / 1000));
}
