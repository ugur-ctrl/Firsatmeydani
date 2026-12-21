import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import type { AuthTokens, LoginRequest, RegisterRequest, User } from '@firsatmeydani/api-client';
import { bookingApi } from '@/api/booking';
import { setAccessToken, setSessionHandlers } from '@/api/client';
import { KEYS } from './storage';

/**
 * Oturum: erişim jetonu yalnız bellekte; refresh jetonu iOS/Android'de SecureStore'da (Keychain/Keystore),
 * web'de localStorage'da (web için httpOnly çerez önerisi: docs/EKRAN_AKISI.md "Bilinen eksikler").
 */
const sessionStore = {
  async get(): Promise<string | null> {
    if (Platform.OS === 'web') return AsyncStorage.getItem(KEYS.session);
    return SecureStore.getItemAsync(KEYS.session);
  },
  async set(token: string | null): Promise<void> {
    if (Platform.OS === 'web') {
      if (token) await AsyncStorage.setItem(KEYS.session, token);
      else await AsyncStorage.removeItem(KEYS.session);
      return;
    }
    if (token) await SecureStore.setItemAsync(KEYS.session, token);
    else await SecureStore.deleteItemAsync(KEYS.session);
  },
};

interface AuthState {
  user: User | null;
  ready: boolean;
  login(body: LoginRequest): Promise<void>;
  register(body: RegisterRequest): Promise<void>;
  logout(): Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const refreshRef = useRef<string | null>(null);

  const accept = useCallback(async (t: AuthTokens) => {
    setAccessToken(t.accessToken);
    refreshRef.current = t.refreshToken;
    setRefreshToken(t.refreshToken);
    setUser(t.user);
    await sessionStore.set(t.refreshToken);
  }, []);

  const clear = useCallback(async () => {
    setAccessToken(null);
    refreshRef.current = null;
    setRefreshToken(null);
    setUser(null);
    await sessionStore.set(null);
  }, []);

  // Süresi dolan erişim jetonu: 401 → refresh jetonuyla bir kez yenile → isteği tekrarla; olmazsa girişe.
  useEffect(() => {
    setSessionHandlers({
      refresh: async () => {
        const saved = refreshRef.current;
        if (!saved) return null;
        const t = await bookingApi.refresh({ refreshToken: saved });
        await accept(t);
        return t.accessToken;
      },
      onExpired: () => {
        void clear().then(() => router.push('/hesap/giris'));
      },
    });
    return () => setSessionHandlers(null);
  }, [accept, clear]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const saved = await sessionStore.get();
        if (saved) {
          const t = await bookingApi.refresh({ refreshToken: saved });
          if (alive) await accept(t);
        }
      } catch {
        await sessionStore.set(null);
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [accept]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      login: async (body) => accept(await bookingApi.login(body)),
      register: async (body) => accept(await bookingApi.register(body)),
      logout: async () => {
        try {
          if (refreshToken) await bookingApi.logout({ refreshToken });
        } finally {
          await clear();
        }
      },
    }),
    [user, ready, refreshToken, accept, clear],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth, AuthProvider içinde kullanılmalı');
  return ctx;
}
