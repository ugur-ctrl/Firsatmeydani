import AsyncStorage from '@react-native-async-storage/async-storage';
import { hasStaffToken, staffApi, staffSession } from './session';

type Handler = (req: Request) => Response | Promise<Response>;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': status < 400 ? 'application/json' : 'application/problem+json' },
  });

const staffUser = {
  id: 'usr_s',
  email: 'ops@example.test',
  fullName: 'Test Operasyon',
  roles: ['OPERATIONS'],
  mfaEnabled: false,
  createdAt: '2027-01-01T00:00:00Z',
};
const tokens = (mfaStatus: string, extra: object = {}) => ({
  accessToken: `at-${mfaStatus}`,
  refreshToken: `rt-${mfaStatus}`,
  expiresIn: 900,
  user: staffUser,
  mfaStatus,
  ...extra,
});

let calls: Request[] = [];
function serve(routes: Record<string, Handler>) {
  calls = [];
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input, init);
    calls.push(req);
    const key = `${req.method} ${new URL(req.url).pathname.replace(/^\/v1/, '')}`;
    const h = routes[key];
    if (!h) throw new Error(`beklenmeyen ${key}`);
    return h(req);
  }) as typeof fetch;
}

beforeEach(() => staffSession.reset());

describe('personel oturumu (yalnız bellekte)', () => {
  it('SETUP_REQUIRED → kurulum → kurtarma kodları bir kez → panel; jeton kalıcı depoya yazılmaz', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    serve({
      'POST /auth/login': () => json(200, tokens('SETUP_REQUIRED')),
      'POST /auth/mfa/setup': () =>
        json(200, {
          secret: 'JBSWY3DPEHPK3PXP',
          otpauthUri: 'otpauth://totp/x?secret=JBSWY3DPEHPK3PXP',
        }),
      'POST /auth/mfa/activate': () =>
        json(200, {
          recoveryCodes: Array.from(
            { length: 10 },
            (_, i) => `AAAA-BBBB-CCCC-DDD${'ABCDEFGHIJ'[i]}`,
          ),
          tokens: tokens('VERIFIED', { user: { ...staffUser, mfaEnabled: true } }),
        }),
    });
    expect(await staffSession.login('ops@example.test', 'parola-parola')).toBe('ok');
    expect(staffSession.get().phase).toBe('setup');
    await staffSession.startSetup();
    expect(calls.at(-1)!.headers.get('Authorization')).toBe('Bearer at-SETUP_REQUIRED');
    await staffSession.activate('123456');
    expect(staffSession.get().phase).toBe('recovery');
    expect(staffSession.get().recoveryCodes).toHaveLength(10);
    staffSession.acknowledgeRecoveryCodes();
    expect(staffSession.get()).toMatchObject({ phase: 'ready', recoveryCodes: null });
    expect(setItem).not.toHaveBeenCalled();
  });

  it('müşteri hesabı reddedilir ve jetonu iptal edilir', async () => {
    serve({
      'POST /auth/login': () =>
        json(200, { ...tokens('NOT_REQUIRED'), user: { ...staffUser, roles: ['CUSTOMER'] } }),
      'POST /auth/logout': () => new Response(null, { status: 204 }),
    });
    expect(await staffSession.login('m@example.com', 'parola-parola')).toBe('notStaff');
    expect(staffSession.get().phase).toBe('signedOut');
    expect(hasStaffToken()).toBe(false);
    expect(calls.map((c) => new URL(c.url).pathname)).toContain('/v1/auth/logout');
  });

  it('VERIFICATION_REQUIRED → kurtarma koduyla doğrulama, kalan kod sayısı', async () => {
    serve({
      'POST /auth/login': () => json(200, tokens('VERIFICATION_REQUIRED')),
      'POST /auth/mfa/verify': async (req) => {
        expect(await req.json()).toEqual({ recoveryCode: 'ABCD-EFGH-IJKL-MNOP' });
        return json(200, tokens('VERIFIED', { recoveryCodesRemaining: 2 }));
      },
    });
    await staffSession.login('ops@example.test', 'parola-parola');
    expect(staffSession.get().phase).toBe('verify');
    await staffSession.verify({ recoveryCode: 'ABCD-EFGH-IJKL-MNOP' });
    expect(staffSession.get()).toMatchObject({ phase: 'ready', recoveryRemaining: 2 });
  });

  it('403 MFA_REQUIRED doğrulamaya döndürür; FORBIDDEN oturumu değiştirmez', async () => {
    serve({
      'POST /auth/login': () =>
        json(200, tokens('VERIFIED', { user: { ...staffUser, mfaEnabled: true } })),
      'GET /admin/audit-events': () =>
        json(403, { title: 'Yetki yok', status: 403, code: 'FORBIDDEN' }),
      'GET /admin/providers': () => json(403, { title: 'MFA', status: 403, code: 'MFA_REQUIRED' }),
    });
    await staffSession.login('ops@example.test', 'parola-parola');
    const forbidden = await staffApi.admin.auditEvents().catch((e: unknown) => e);
    staffSession.handleError(forbidden);
    expect(staffSession.get().phase).toBe('ready');
    const mfa = await staffApi.admin.providers().catch((e: unknown) => e);
    staffSession.handleError(mfa);
    expect(staffSession.get()).toMatchObject({ phase: 'verify', notice: 'mfaAgain' });
  });

  it('süresi dolan jeton bir kez yenilenir; yenileme olmazsa oturum kapanır', async () => {
    let refreshed = 0;
    serve({
      'POST /auth/login': () => json(200, tokens('VERIFIED')),
      'POST /auth/refresh': () => {
        refreshed += 1;
        return refreshed === 1
          ? json(200, { ...tokens('VERIFIED'), accessToken: 'at-yeni', refreshToken: 'rt-yeni' })
          : json(401, { title: 'Oturum', status: 401, code: 'INVALID_REFRESH_TOKEN' });
      },
      'GET /admin/providers': (req) =>
        req.headers.get('Authorization') === 'Bearer at-yeni'
          ? json(200, { checkedAt: '2027-01-01T00:00:00Z', mock: true, providers: [] })
          : json(401, { title: 'Oturum', status: 401, code: 'UNAUTHORIZED' }),
      'GET /admin/refunds': () => json(401, { title: 'Oturum', status: 401, code: 'UNAUTHORIZED' }),
    });
    await staffSession.login('ops@example.test', 'parola-parola');
    await expect(staffApi.admin.providers()).resolves.toMatchObject({ mock: true });
    await expect(staffApi.admin.listRefunds()).rejects.toMatchObject({ status: 401 });
    expect(staffSession.get()).toMatchObject({ phase: 'signedOut', notice: 'expired' });
    expect(hasStaffToken()).toBe(false);
  });
});
