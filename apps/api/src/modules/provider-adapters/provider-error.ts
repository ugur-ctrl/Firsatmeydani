export type ProviderErrorCode =
  | 'TIMEOUT'
  | 'UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'CIRCUIT_OPEN'
  | 'INVALID_RESPONSE'
  | 'BAD_REQUEST'
  | 'NOT_FOUND'
  | 'ABORTED';

/** Devre kesiciye hata olarak sayılan kodlar (sağlayıcı sağlığını gösterir). */
const BREAKER_FAILURES: ReadonlySet<ProviderErrorCode> = new Set([
  'TIMEOUT',
  'UNAVAILABLE',
  'INVALID_RESPONSE',
]);

/** Yeniden denenebilir kodlar (yalnız idempotent okumalarda). */
const RETRYABLE: ReadonlySet<ProviderErrorCode> = new Set(['TIMEOUT', 'UNAVAILABLE']);

export class ProviderError extends Error {
  constructor(
    readonly providerId: string,
    readonly code: ProviderErrorCode,
    message: string,
  ) {
    super(`[${providerId}] ${code}: ${message}`);
    this.name = 'ProviderError';
  }

  get retryable(): boolean {
    return RETRYABLE.has(this.code);
  }

  get countsAsFailure(): boolean {
    return BREAKER_FAILURES.has(this.code);
  }
}

export function toProviderError(providerId: string, err: unknown): ProviderError {
  if (err instanceof ProviderError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  return new ProviderError(providerId, 'INVALID_RESPONSE', msg);
}
