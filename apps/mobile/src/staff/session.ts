import {
  ApiError,
  createApiClient,
  createRefreshingFetch,
  type AuthTokens,
  type FirsatmeydaniApi,
  type MfaVerifyRequest,
  type User,
} from '@firsatmeydani/api-client';
import { useSyncExternalStore } from 'react';
import { config } from '@/config/env';
import { isStaff } from './roles';

/**
 * Personel oturumu — YALNIZ BELLEKTE. Erişim ve yenileme jetonu hiçbir kalıcı depoya (SecureStore,
 * AsyncStorage, localStorage, çerez) yazılmaz; sekme kapanınca/yenilenince oturum biter (docs/GUVENLIK.md).
 * Müşteri oturumundan (state/auth.tsx) tamamen ayrıdır: ayrı istemci, ayrı jeton.
 *
 * Aşamalar (sunucunun `mfaStatus` alanına göre):
 *   signedOut → setup (SETUP_REQUIRED) → recovery (kodlar bir kez) → ready
 *   signedOut → verify (VERIFICATION_REQUIRED) → ready
 */
export type StaffPhase = 'signedOut' | 'setup' | 'verify' | 'recovery' | 'ready';
export type StaffNotice = 'expired' | 'mfaAgain' | null;

export interface StaffState {
  phase: StaffPhase;
  user: User | null;
  /** Etkinleştirme sonrası bir kez gösterilecek kurtarma kodları; onaydan sonra bellekten silinir. */
  recoveryCodes: string[] | null;
  recoveryRemaining: number | null;
  notice: StaffNotice;
}

const initial: StaffState = {
  phase: 'signedOut',
  user: null,
  recoveryCodes: null,
  recoveryRemaining: null,
  notice: null,
};

let state: StaffState = initial;
let accessToken: string | null = null;
let refreshToken: string | null = null;
const listeners = new Set<() => void>();

function set(patch: Partial<StaffState>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function phaseOf(t: AuthTokens): StaffPhase {
  switch (t.mfaStatus) {
    case 'SETUP_REQUIRED':
      return 'setup';
    case 'VERIFIED':
      return 'ready';
    default:
      return 'verify';
  }
}

function accept(t: AuthTokens): void {
  accessToken = t.accessToken;
  refreshToken = t.refreshToken;
}

/** Personel istemcisi: süresi dolan erişim jetonunu bir kez yeniler; olmazsa oturumu kapatır. */
export const staffApi: FirsatmeydaniApi = createApiClient({
  baseUrl: config.apiUrl,
  getAccessToken: () => accessToken,
  fetch: createRefreshingFetch({
    refresh: async () => {
      if (!refreshToken) return null;
      const t = await staffApi.refresh({ refreshToken });
      accept(t);
      set({ user: t.user });
      return t.accessToken;
    },
    onExpired: () => clearSession('expired'),
  }),
});

function clearSession(notice: StaffNotice = null): void {
  accessToken = null;
  refreshToken = null;
  state = { ...initial, notice };
  listeners.forEach((l) => l());
}

export const staffSession = {
  get: (): StaffState => state,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /** Parola girişi; müşteri hesabı reddedilir (jeton hemen iptal edilir). */
  async login(email: string, password: string): Promise<'ok' | 'notStaff'> {
    const t = await staffApi.login({ email, password });
    if (!isStaff(t.user)) {
      await staffApi.logout({ refreshToken: t.refreshToken }).catch(() => undefined);
      return 'notStaff';
    }
    accept(t);
    set({ phase: phaseOf(t), user: t.user, notice: null, recoveryRemaining: null });
    return 'ok';
  },

  startSetup: () => staffApi.startMfaSetup(),

  /** TOTP'yi etkinleştirir; eski oturumlar sunucuda iptal edilir, yeni jetonlar MFA'lıdır. */
  async activate(code: string): Promise<void> {
    const res = await staffApi.activateMfa({ code });
    accept(res.tokens);
    set({ phase: 'recovery', user: res.tokens.user, recoveryCodes: res.recoveryCodes });
  },

  acknowledgeRecoveryCodes(): void {
    set({ phase: 'ready', recoveryCodes: null });
  },

  async verify(body: MfaVerifyRequest): Promise<void> {
    const t = await staffApi.verifyMfa(body);
    accept(t);
    set({
      phase: 'ready',
      user: t.user,
      notice: null,
      recoveryRemaining: t.recoveryCodesRemaining ?? null,
    });
  },

  async logout(): Promise<void> {
    const rt = refreshToken;
    clearSession();
    if (rt) await staffApi.logout({ refreshToken: rt }).catch(() => undefined);
  },

  /**
   * `/admin` çağrısının 403 yanıtı: MFA_REQUIRED oturumu doğrulama adımına döndürür (FORBIDDEN ise ekran
   * yetki yok mesajı gösterir; oturum değişmez).
   */
  handleError(err: unknown): void {
    if (err instanceof ApiError && err.status === 403 && err.code === 'MFA_REQUIRED') {
      if (!state.user?.mfaEnabled) set({ phase: 'setup', notice: 'mfaAgain' });
      else set({ phase: 'verify', notice: 'mfaAgain' });
    }
  },

  /** Testler için. */
  reset(): void {
    clearSession();
  },
};

/** Bellekteki jetonun var olup olmadığı (test/teşhis); jetonun kendisi dışarı verilmez. */
export function hasStaffToken(): boolean {
  return accessToken !== null;
}

export function useStaffSession(): StaffState {
  return useSyncExternalStore(staffSession.subscribe, staffSession.get, staffSession.get);
}
