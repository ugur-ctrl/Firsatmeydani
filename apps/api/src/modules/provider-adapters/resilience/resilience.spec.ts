import { AdapterResult, BaseAdapter, Capability, ok, RawFlightOffer } from '../adapter.types';
import { ProviderError } from '../provider-error';
import { CircuitBreaker } from './circuit-breaker';
import { backoffDelay } from './backoff';
import { DEFAULT_POLICY, ResilientAdapter } from './resilient-adapter';
import { TokenBucket } from './token-bucket';

class FakeAdapter extends BaseAdapter {
  readonly id = 'fake';
  readonly name = 'Fake';
  readonly type = 'FLIGHT' as const;
  readonly isMock = true;
  readonly capabilities = new Set<Capability>(['searchFlights', 'book', 'health']);
  searchCalls = 0;
  bookCalls = 0;
  failures: (ProviderError | 'hang' | null)[] = [];

  override async searchFlights(): Promise<AdapterResult<RawFlightOffer[]>> {
    this.searchCalls++;
    return this.next(ok([]));
  }
  override async book(): Promise<AdapterResult<never>> {
    this.bookCalls++;
    return this.next(ok(undefined as never));
  }
  private async next<T>(v: T): Promise<T> {
    const f = this.failures.shift();
    if (f === 'hang') return new Promise<T>(() => undefined);
    if (f) throw f;
    return v;
  }
}

const unavailable = (): ProviderError => new ProviderError('fake', 'UNAVAILABLE', 'x');

function wrap(inner: FakeAdapter, now = () => 0, overrides = {}) {
  return new ResilientAdapter(
    inner,
    { ...DEFAULT_POLICY, timeoutMs: 50, retries: 1, ...overrides },
    { now, sleep: async () => undefined, random: () => 0.5 },
  );
}

describe('TokenBucket', () => {
  it('kapasite tükenince reddeder, zamanla dolar', () => {
    let t = 0;
    const b = new TokenBucket({ capacity: 2, refillPerSecond: 1 }, () => t);
    expect(b.tryTake()).toBe(true);
    expect(b.tryTake()).toBe(true);
    expect(b.tryTake()).toBe(false);
    t = 1000;
    expect(b.tryTake()).toBe(true);
  });
});

describe('CircuitBreaker', () => {
  it('eşikte açılır, süre sonunda tek deneme ile yarı açık olur', () => {
    let t = 0;
    const cb = new CircuitBreaker({ failureThreshold: 3, openMs: 1000 }, () => t);
    for (let i = 0; i < 3; i++) {
      expect(cb.tryAcquire()).toBe(true);
      cb.onFailure();
    }
    expect(cb.currentState()).toBe('OPEN');
    expect(cb.tryAcquire()).toBe(false);
    t = 1000;
    expect(cb.currentState()).toBe('HALF_OPEN');
    expect(cb.tryAcquire()).toBe(true);
    expect(cb.tryAcquire()).toBe(false); // yalnız tek deneme
    cb.onFailure();
    expect(cb.currentState()).toBe('OPEN');
    t = 2000;
    expect(cb.tryAcquire()).toBe(true);
    cb.onSuccess();
    expect(cb.currentState()).toBe('CLOSED');
  });
});

describe('backoffDelay', () => {
  it('üstel büyür ve tavanla sınırlanır', () => {
    expect(backoffDelay(0, 100, 800, () => 0.999)).toBe(99);
    expect(backoffDelay(2, 100, 800, () => 0.999)).toBe(399);
    expect(backoffDelay(10, 100, 800, () => 0.999)).toBe(799);
  });
});

describe('ResilientAdapter', () => {
  it('asılı kalan çağrıyı zaman aşımıyla keser', async () => {
    const inner = new FakeAdapter();
    inner.failures = ['hang', 'hang'];
    await expect(wrap(inner).searchFlights({} as never)).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect(inner.searchCalls).toBe(2); // 1 deneme + 1 retry
  });

  it('idempotent okumada geçici hatayı yeniden dener', async () => {
    const inner = new FakeAdapter();
    inner.failures = [unavailable()];
    const r = await wrap(inner).searchFlights({} as never);
    expect(r.kind).toBe('ok');
    expect(inner.searchCalls).toBe(2);
  });

  it('book (yan etkili) asla otomatik tekrarlanmaz', async () => {
    const inner = new FakeAdapter();
    inner.failures = [unavailable()];
    await expect(wrap(inner).book({} as never)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(inner.bookCalls).toBe(1);
  });

  it('desteklenmeyen yetenek tipli unsupported döner (istisna değil)', async () => {
    const r = await wrap(new FakeAdapter()).hold('ref');
    expect(r).toEqual({ kind: 'unsupported', capability: 'hold', reason: expect.any(String) });
  });

  it('art arda hatalarda devre açılır ve çağrı yapılmadan reddeder', async () => {
    const inner = new FakeAdapter();
    inner.failures = Array.from({ length: 10 }, unavailable);
    const a = wrap(inner, () => 0, { breaker: { failureThreshold: 4, openMs: 30_000 } });
    await expect(a.searchFlights({} as never)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    await expect(a.searchFlights({} as never)).rejects.toMatchObject({ code: 'UNAVAILABLE' });
    expect(a.snapshot().circuit).toBe('OPEN');
    const before = inner.searchCalls;
    await expect(a.searchFlights({} as never)).rejects.toMatchObject({ code: 'CIRCUIT_OPEN' });
    expect(inner.searchCalls).toBe(before);
  });

  it('rate limit aşılınca sağlayıcıyı çağırmadan RATE_LIMITED', async () => {
    const inner = new FakeAdapter();
    const a = wrap(inner, () => 0, { rateLimit: { capacity: 1, refillPerSecond: 0.001 } });
    await a.searchFlights({} as never);
    await expect(a.searchFlights({} as never)).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    expect(inner.searchCalls).toBe(1);
  });
});
