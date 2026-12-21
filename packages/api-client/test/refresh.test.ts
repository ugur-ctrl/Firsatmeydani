import { createApiClient, createRefreshingFetch, parseRetryAfter, ApiError } from '../src';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/problem+json', 'X-Request-Id': 'req-hdr' },
  });

const unauthorized = () =>
  json(401, { title: 'Oturum gerekli', status: 401, code: 'UNAUTHORIZED', requestId: 'req-1' });

function recorder(responses: Response[]) {
  const seen: Array<{ url: string; auth: string | null; body: string | null }> = [];
  const fn = (async (input: RequestInfo | URL) => {
    const req = input as Request;
    seen.push({
      url: req.url,
      auth: req.headers.get('Authorization'),
      body: req.body ? await req.text() : null,
    });
    const next = responses.shift();
    if (!next) throw new Error('beklenmeyen çağrı');
    return next;
  }) as typeof fetch;
  return { fn, seen };
}

describe('createRefreshingFetch', () => {
  it('401 sonrası bir kez yeniler ve isteği yeni jetonla aynı gövdeyle tekrarlar', async () => {
    let token = 'eski';
    const rec = recorder([unauthorized(), json(200, { items: [], nextCursor: null })]);
    const refresh = jest.fn(async () => (token = 'yeni'));
    const api = createApiClient({
      baseUrl: 'http://x/v1',
      getAccessToken: () => token,
      fetch: createRefreshingFetch({ refresh, fetch: rec.fn }),
    });
    await api.admin
      .resolveBooking('bk_1', { toStatus: 'FAILED', reason: 'gerekçe on karakter' })
      .catch(() => undefined);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(rec.seen.map((s) => s.auth)).toEqual(['Bearer eski', 'Bearer yeni']);
    expect(rec.seen[1]!.body).toBe(rec.seen[0]!.body);
  });

  it('yenileme başarısızsa onExpired çağrılır ve 401 hatası döner', async () => {
    const rec = recorder([unauthorized()]);
    const onExpired = jest.fn();
    const api = createApiClient({
      baseUrl: 'http://x/v1',
      getAccessToken: () => 'eski',
      fetch: createRefreshingFetch({ refresh: async () => null, onExpired, fetch: rec.fn }),
    });
    const err = await api.listMyBookings().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(401);
    expect((err as ApiError).requestId).toBe('req-1');
    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it('/auth uçlarında ve jetonsuz isteklerde yenileme denenmez', async () => {
    const rec = recorder([unauthorized(), unauthorized()]);
    const refresh = jest.fn(async () => 'yeni');
    const api = createApiClient({
      baseUrl: 'http://x/v1',
      getAccessToken: () => 'eski',
      fetch: createRefreshingFetch({ refresh, fetch: rec.fn }),
    });
    await api.verifyMfa({ code: '123456' }).catch(() => undefined);
    const anon = createApiClient({
      baseUrl: 'http://x/v1',
      fetch: createRefreshingFetch({ refresh, fetch: rec.fn }),
    });
    await anon.listMyBookings().catch(() => undefined);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('eşzamanlı 401lerde tek yenileme yapılır', async () => {
    let token = 'eski';
    const rec = recorder([
      unauthorized(),
      unauthorized(),
      json(200, { items: [], nextCursor: null }),
      json(200, { items: [], nextCursor: null }),
    ]);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const refresh = jest.fn(async () => {
      await gate;
      return (token = 'yeni');
    });
    const api = createApiClient({
      baseUrl: 'http://x/v1',
      getAccessToken: () => token,
      fetch: createRefreshingFetch({ refresh, fetch: rec.fn }),
    });
    const both = Promise.all([api.admin.listRefunds(), api.admin.listRefunds()]);
    await new Promise((r) => setTimeout(r, 10));
    release();
    await both;
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe('ApiError meta', () => {
  it('Retry-After ve X-Request-Id başlıklarını okur', async () => {
    const res = new Response(JSON.stringify({ title: 'Çok fazla istek', status: 429 }), {
      status: 429,
      headers: {
        'content-type': 'application/problem+json',
        'Retry-After': '17',
        'X-Request-Id': 'req-429',
      },
    });
    const api = createApiClient({
      baseUrl: 'http://x/v1',
      fetch: (async () => res) as typeof fetch,
    });
    const err = (await api.admin.providers().catch((e: unknown) => e)) as ApiError;
    expect(err.retryAfterSeconds).toBe(17);
    expect(err.requestId).toBe('req-429');
  });

  it('parseRetryAfter saniye ve HTTP tarihini çözer', () => {
    expect(parseRetryAfter('5')).toBe(5);
    expect(parseRetryAfter(null)).toBeNull();
    expect(parseRetryAfter('anlamsız')).toBeNull();
    const now = Date.parse('2027-01-01T00:00:00Z');
    expect(parseRetryAfter('Fri, 01 Jan 2027 00:00:30 GMT', now)).toBe(30);
  });
});
