import { ApiError } from './errors';

export type UuidFactory = () => string;

/** RFC 4122 v4; `crypto.randomUUID` yoksa `crypto.getRandomValues` ile üretir. */
export const defaultUuid: UuidFactory = () => {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  if (!c || typeof c.getRandomValues !== 'function') {
    throw new Error('Güvenli rastgele sayı üreteci bulunamadı (crypto.getRandomValues).');
  }
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};

/** Anahtarı belirleyen kararlı parmak izi: aynı işlem + aynı gövde → aynı kapsam. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'undefined';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

export interface IdempotencyOptions {
  /** Otomatik tekrar sayısı (ağ hatası, 429, 502–504). Varsayılan 2. */
  retries?: number;
  /** Denemeler arası bekleme (ms); deneme numarasıyla çarpılır. Varsayılan 400. */
  backoffMs?: number;
}

/**
 * Durum değiştiren çağrılar için Idempotency-Key yöneticisi.
 *
 * - Aynı kapsam (işlem + gövde parmak izi) için anahtar, kesin bir yanıt alınana kadar SAKLANIR:
 *   otomatik tekrar ve kullanıcının "Tekrar dene" düğmesi aynı anahtarı gönderir, sunucu ilk yanıtı döndürür.
 * - Kesin yanıt (2xx veya tekrarlanamaz 4xx) alınınca anahtar bırakılır; aynı işlem yeniden başlatılırsa
 *   yeni anahtar üretilir.
 */
export class IdempotencyKeys {
  private readonly keys = new Map<string, string>();

  constructor(
    private readonly uuid: UuidFactory = defaultUuid,
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((r) => setTimeout(r, ms)),
  ) {}

  keyFor(scope: string): string {
    let key = this.keys.get(scope);
    if (!key) {
      key = this.uuid();
      this.keys.set(scope, key);
    }
    return key;
  }

  release(scope: string): void {
    this.keys.delete(scope);
  }

  /** Bekleyen (kesin yanıt alınmamış) anahtar sayısı — test ve tanılama için. */
  get pendingCount(): number {
    return this.keys.size;
  }

  async run<T>(
    scope: string,
    call: (idempotencyKey: string) => Promise<T>,
    options: IdempotencyOptions = {},
  ): Promise<T> {
    const retries = options.retries ?? 2;
    const backoff = options.backoffMs ?? 400;
    const key = this.keyFor(scope);
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await call(key);
        this.release(scope);
        return result;
      } catch (err) {
        const retryable = err instanceof ApiError ? err.isRetryable : false;
        if (!retryable) {
          this.release(scope);
          throw err;
        }
        if (attempt >= retries) throw err; // anahtar saklı kalır: kullanıcı tekrar denerse aynı anahtar
        await this.sleep(backoff * (attempt + 1));
      }
    }
  }
}
