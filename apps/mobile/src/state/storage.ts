import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Money } from '@firsatmeydani/api-client';

/**
 * Cihazda tutulan kullanıcı alışkanlıkları. Kişisel veri (yolcu adı, pasaport) burada SAKLANMAZ;
 * yalnız arama ölçütleri, favori teklif özeti ve misafir rezervasyon jetonu.
 */
export const KEYS = {
  recentSearches: 'fm.recentSearches.v1',
  favorites: 'fm.favorites.v1',
  guestBookings: 'fm.guestBookings.v1',
  session: 'fm.session.v1',
  voiceConsent: 'fm.voiceConsent.v1',
} as const;

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

/* ---------------------------- Son aramalar ---------------------------- */

export type RecentSearch =
  | {
      kind: 'flight';
      origin: string;
      destination: string;
      date: string;
      adults: number;
      children: number;
      infants: number;
      cabin: string;
      savedAt: string;
    }
  | {
      kind: 'hotel';
      region: string;
      checkIn: string;
      checkOut: string;
      adults: number;
      childAges: number[];
      savedAt: string;
    };

const MAX_RECENT = 8;

export function recentSearchKey(s: RecentSearch): string {
  return s.kind === 'flight'
    ? `f:${s.origin}:${s.destination}:${s.date}:${s.adults}:${s.children}:${s.infants}:${s.cabin}`
    : `h:${s.region}:${s.checkIn}:${s.checkOut}:${s.adults}:${s.childAges.join('-')}`;
}

export const recentSearches = {
  list: () => readJson<RecentSearch[]>(KEYS.recentSearches, []),
  async add(s: RecentSearch): Promise<RecentSearch[]> {
    const list = await recentSearches.list();
    const key = recentSearchKey(s);
    const next = [s, ...list.filter((x) => recentSearchKey(x) !== key)].slice(0, MAX_RECENT);
    await writeJson(KEYS.recentSearches, next);
    return next;
  },
  clear: () => AsyncStorage.removeItem(KEYS.recentSearches),
};

/* ------------------------------ Favoriler ----------------------------- */

export interface Favorite {
  offerId: string;
  productType: 'FLIGHT' | 'HOTEL';
  title: string;
  subtitle: string;
  /** Kaydedildiği andaki toplam — güncel fiyat değildir, ekranda böyle belirtilir. */
  totalAtSave: Money;
  savedAt: string;
}

/** Oku-değiştir-yaz sıraya girer: art arda hızlı kaydırmada kayıtlar birbirini ezmez. */
let favoritesQueue: Promise<unknown> = Promise.resolve();
function updateFavorites(change: (list: Favorite[]) => Favorite[]): Promise<Favorite[]> {
  const run = favoritesQueue.then(async () => {
    const next = change(await favorites.list());
    await writeJson(KEYS.favorites, next);
    return next;
  });
  favoritesQueue = run.catch(() => undefined);
  return run;
}

export const favorites = {
  list: () => readJson<Favorite[]>(KEYS.favorites, []),
  /** Zaten varsa dokunmaz. */
  add: (f: Favorite) =>
    updateFavorites((list) => (list.some((x) => x.offerId === f.offerId) ? list : [f, ...list])),
  toggle: (f: Favorite) =>
    updateFavorites((list) =>
      list.some((x) => x.offerId === f.offerId)
        ? list.filter((x) => x.offerId !== f.offerId)
        : [f, ...list],
    ),
  remove: (offerId: string) => updateFavorites((list) => list.filter((x) => x.offerId !== offerId)),
};

/* ------------------------ Sesle arama onayı --------------------------- */

/** Onay metni anlamlı değişirse artırılır: eski onay geçersiz olur ve yeniden sorulur. */
export const VOICE_CONSENT_VERSION = 1;

export interface VoiceConsent {
  version: number;
  acceptedAt: string;
}

export const voiceConsent = {
  async get(): Promise<VoiceConsent | null> {
    const c = await readJson<VoiceConsent | null>(KEYS.voiceConsent, null);
    return c?.version === VOICE_CONSENT_VERSION ? c : null;
  },
  async give(): Promise<VoiceConsent> {
    const c = { version: VOICE_CONSENT_VERSION, acceptedAt: new Date().toISOString() };
    await writeJson(KEYS.voiceConsent, c);
    return c;
  },
  withdraw: () => AsyncStorage.removeItem(KEYS.voiceConsent),
};

/* --------------------- Misafir rezervasyon jetonları -------------------- */

export interface GuestBookingRef {
  bookingId: string;
  guestAccessToken: string;
  summary?: string;
  createdAt: string;
}

export const guestBookings = {
  list: () => readJson<GuestBookingRef[]>(KEYS.guestBookings, []),
  async add(ref: GuestBookingRef): Promise<void> {
    const list = await guestBookings.list();
    await writeJson(KEYS.guestBookings, [
      ref,
      ...list.filter((x) => x.bookingId !== ref.bookingId),
    ]);
  },
  async tokenFor(bookingId: string): Promise<string | null> {
    return (
      (await guestBookings.list()).find((x) => x.bookingId === bookingId)?.guestAccessToken ?? null
    );
  },
};

export { readJson, writeJson };
