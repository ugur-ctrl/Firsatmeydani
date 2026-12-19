import { ApiError, IdempotencyKeys, createApiClient, stableStringify } from '../src';

type Captured = { url: string; method: string; headers: Headers; body: string | null };

function fakeFetch(responses: Array<Response | Error>) {
  const calls: Captured[] = [];
  const fn = (async (input: RequestInfo | URL) => {
    const req = input as Request;
    calls.push({
      url: req.url,
      method: req.method,
      headers: req.headers,
      body: req.body ? await req.text() : null,
    });
    const next = responses.shift();
    if (!next) throw new Error('beklenmeyen çağrı');
    if (next instanceof Error) throw next;
    return next;
  }) as typeof fetch;
  return { fn, calls };
}

const json = (status: number, body: unknown, type = 'application/json') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': type } });

const booking = {
  id: 'bk_0123456789',
  productType: 'FLIGHT',
  offerId: 'fo_' + 'a'.repeat(32),
  status: 'AWAITING_PAYMENT',
  isConfirmed: false,
  total: { amountMinor: 100000, currency: 'TRY' },
  paymentStatus: 'NONE',
  provider: { id: 'mock-ucus-a', name: 'Mock A', mock: true },
  timeline: [],
  createdAt: '2027-01-01T00:00:00Z',
  updatedAt: '2027-01-01T00:00:00Z',
};

const createBody = {
  offerId: 'fo_' + 'a'.repeat(32),
  contact: { email: 'a@example.com', phone: '+905551112233' },
  travellers: [
    { type: 'ADT' as const, firstName: 'Ada', lastName: 'Yılmaz', birthDate: '1990-01-01' },
  ],
};

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const noSleep = () => Promise.resolve();

beforeEach(() => {
  n = 0;
});

describe('createApiClient', () => {
  it('Idempotency-Key ve Authorization başlıklarını ekler', async () => {
    const { fn, calls } = fakeFetch([json(201, booking)]);
    const api = createApiClient({
      baseUrl: 'http://api.test/v1/',
      fetch: fn,
      getAccessToken: () => 'jwt-1',
      idempotency: new IdempotencyKeys(uuid, noSleep),
    });
    const res = await api.createBooking(createBody);
    expect(res.id).toBe('bk_0123456789');
    expect(calls[0]!.url).toBe('http://api.test/v1/bookings');
    expect(calls[0]!.headers.get('Idempotency-Key')).toBe('00000000-0000-4000-8000-000000000001');
    expect(calls[0]!.headers.get('Authorization')).toBe('Bearer jwt-1');
  });

  it('ağ hatasında aynı anahtarla tekrar dener', async () => {
    const keys = new IdempotencyKeys(uuid, noSleep);
    const { fn, calls } = fakeFetch([
      new TypeError('Failed to fetch'),
      json(503, { title: 'Geçici hata', status: 503 }, 'application/problem+json'),
      json(201, booking),
    ]);
    const api = createApiClient({ baseUrl: 'http://api.test/v1', fetch: fn, idempotency: keys });
    await api.createBooking(createBody);
    const used = calls.map((c) => c.headers.get('Idempotency-Key'));
    expect(used).toHaveLength(3);
    expect(new Set(used).size).toBe(1);
    expect(keys.pendingCount).toBe(0);
  });

  it('tekrarlar tükenirse anahtarı saklar; kullanıcı yeniden denerse aynı anahtar gider', async () => {
    const keys = new IdempotencyKeys(uuid, noSleep);
    const { fn, calls } = fakeFetch([
      new TypeError('offline'),
      new TypeError('offline'),
      json(201, booking),
    ]);
    const api = createApiClient({
      baseUrl: 'http://api.test/v1',
      fetch: fn,
      idempotency: keys,
      retry: { retries: 1 },
    });
    await expect(api.createBooking(createBody)).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(keys.pendingCount).toBe(1);
    await api.createBooking(createBody);
    expect(new Set(calls.map((c) => c.headers.get('Idempotency-Key'))).size).toBe(1);
    expect(keys.pendingCount).toBe(0);
  });

  it('kesin yanıttan sonra aynı işlem yeni anahtar alır', async () => {
    const { fn, calls } = fakeFetch([json(201, booking), json(201, booking)]);
    const api = createApiClient({
      baseUrl: 'http://api.test/v1',
      fetch: fn,
      idempotency: new IdempotencyKeys(uuid, noSleep),
    });
    await api.createBooking(createBody);
    await api.createBooking(createBody);
    expect(calls[0]!.headers.get('Idempotency-Key')).not.toBe(
      calls[1]!.headers.get('Idempotency-Key'),
    );
  });

  it('problem+json hatasını ApiError olarak Türkçe başlığıyla döndürür, 4xx tekrar edilmez', async () => {
    const { fn, calls } = fakeFetch([
      json(
        409,
        { title: 'Fiyat yeniden değişti', status: 409, code: 'PRICE_CHANGED_AGAIN' },
        'application/problem+json',
      ),
    ]);
    const api = createApiClient({
      baseUrl: 'http://api.test/v1',
      fetch: fn,
      idempotency: new IdempotencyKeys(uuid, noSleep),
    });
    const err = await api
      .acceptPriceChange('bk_0123456789', { acceptedTotal: { amountMinor: 1, currency: 'TRY' } })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('PRICE_CHANGED_AGAIN');
    expect((err as ApiError).message).toBe('Fiyat yeniden değişti');
    expect(calls).toHaveLength(1);
  });

  it('misafir jetonunu X-Guest-Access-Token başlığıyla gönderir', async () => {
    const { fn, calls } = fakeFetch([json(200, booking)]);
    const api = createApiClient({ baseUrl: 'http://api.test/v1', fetch: fn });
    await api.getBooking('bk_0123456789', 'misafir-jeton');
    expect(calls[0]!.headers.get('X-Guest-Access-Token')).toBe('misafir-jeton');
    expect(calls[0]!.url).toBe('http://api.test/v1/bookings/bk_0123456789');
  });
});

describe('stableStringify', () => {
  it('anahtar sırasından bağımsızdır', () => {
    expect(stableStringify({ b: 1, a: { d: 2, c: [1, { y: 1, x: 2 }] } })).toBe(
      stableStringify({ a: { c: [1, { x: 2, y: 1 }], d: 2 }, b: 1 }),
    );
  });
});
