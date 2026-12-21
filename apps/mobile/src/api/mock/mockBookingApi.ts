/**
 * MOCK rezervasyon / kimlik / ödeme katmanı.
 *
 * `packages/contracts/openapi.yaml` 0.3.0'daki uçların davranışını cihaz içinde taklit eder; tipler
 * şemadan üretilmiş `@firsatmeydani/api-client` tipleridir ve `BookingApi` arayüzünü uygular. Bu yüzden
 * Aşama 4 API'si hazır olduğunda geçiş yalnız `EXPO_PUBLIC_BOOKING_API=live` ayarıdır (src/api/booking.ts).
 *
 * Gerçek ödeme, gerçek kart verisi veya gerçek sağlayıcı YOKTUR. Fiyat teyidi için gerçek (mock sağlayıcılı)
 * API'nin `GET /offers/{id}` ve `POST /offers/{id}/reprice` uçları kullanılır.
 */
import {
  ApiError,
  IdempotencyKeys,
  stableStringify,
  type AuthTokens,
  type Booking,
  type BookingApi,
  type BookingStatus,
  type CancellationRequest,
  type CatalogApi,
  type Money,
  type Notification,
  type OfferDetail,
  type PaymentStatus,
  type Problem,
  type Refundability,
  type User,
} from '@firsatmeydani/api-client';
import { formatDay, formatDayRange } from '@/lib/format';
import { PHONE_RE } from '@/lib/pax';
import { cityOf } from '@/data/airports';
import type { CheckoutOutcome, MockSettings } from './settings';

const CONFIRMED_STATES: BookingStatus[] = ['CONFIRMED', 'CAPTURED', 'FULFILLED'];
const PRICE_TTL_MS = 15 * 60 * 1000;
const PAYMENT_WINDOW_MS = 20 * 60 * 1000;

interface ScheduledEvent {
  at: number;
  status: BookingStatus;
  paymentStatus?: PaymentStatus;
  note: string;
  providerReference?: string;
  notify?: { template: string; subject: string };
}

interface BookingRecord {
  booking: Omit<Booking, 'guestAccessToken'>;
  ownerUserId: string | null;
  guestToken: string | null;
  acceptAttempts: number;
  refundability: Refundability;
  penaltyPercent: number;
  events: ScheduledEvent[];
}

interface MockUser extends User {
  passwordHash: string;
}

interface PaymentSessionRecord {
  id: string;
  bookingId: string;
  returnUrl: string;
  amount: Money;
  expiresAt: string;
  completed: boolean;
}

export interface MockDb {
  users: MockUser[];
  access: Record<string, string>;
  refresh: Record<string, string>;
  bookings: BookingRecord[];
  notifications: (Notification & { userId: string })[];
  paymentSessions: PaymentSessionRecord[];
  cancellations: CancellationRequest[];
}

export interface MockStorage {
  load(): Promise<MockDb | null>;
  save(db: MockDb): Promise<void>;
}

export interface MockDeps {
  catalog: Pick<CatalogApi, 'getOffer' | 'repriceOffer'>;
  storage: MockStorage;
  settings: () => Promise<MockSettings>;
  getAccessToken: () => string | null;
  uuid: () => string;
  hash: (s: string) => Promise<string>;
  now?: () => number;
}

export interface MockCheckoutInfo {
  session: PaymentSessionRecord;
  booking: Omit<Booking, 'guestAccessToken'>;
}

export interface MockBookingApi extends BookingApi {
  readonly mode: 'mock';
  /** Sandbox ödeme sayfasının webhook'u yerine geçer (yalnız mock). */
  completeCheckout(sessionId: string, outcome: CheckoutOutcome): Promise<{ returnUrl: string }>;
  getCheckout(sessionId: string): Promise<MockCheckoutInfo>;
  reset(): Promise<void>;
}

const emptyDb = (): MockDb => ({
  users: [],
  access: {},
  refresh: {},
  bookings: [],
  notifications: [],
  paymentSessions: [],
  cancellations: [],
});

/** Mock iptal kuralı (sunucudaki tahmini iade ile aynı mantık): iade tutarı ve koşul özeti. */
function refundEstimate(rec: { booking: Booking; refundability: string; penaltyPercent: number }): {
  refundMinor: number;
  policySummary: string;
} {
  const total = rec.booking.total;
  if (rec.refundability === 'NON_REFUNDABLE') {
    return {
      refundMinor: 0,
      policySummary:
        'İade edilemez tarife/oda: iptalde ücret iadesi yapılmaz; vergiler için talep incelenir.',
    };
  }
  const pct =
    rec.refundability === 'REFUNDABLE' ? rec.penaltyPercent : Math.max(rec.penaltyPercent, 50);
  return {
    refundMinor: Math.round((total.amountMinor * (100 - pct)) / 100),
    policySummary:
      pct === 0
        ? 'Ücretsiz iptal koşulu geçerli: tutarın tamamı iade edilir.'
        : `İptalde tutarın %${pct} kadarı kesilir, kalanı iade edilir.`,
  };
}

const OPEN_REQUEST = ['RECEIVED', 'IN_REVIEW', 'APPROVED'];

function problem(status: number, code: string, title: string, extra: Partial<Problem> = {}) {
  return new ApiError(status, {
    type: `https://firsatmeydani.dev/problems/${code.toLowerCase()}`,
    title,
    status,
    code,
    ...extra,
  });
}

function validation(errors: { path: string; message: string }[]) {
  return problem(422, 'VALIDATION_ERROR', 'İstek doğrulanamadı', { errors });
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

const OFFER_ID_RE = /^(fo|ro)_[0-9a-f]{32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function summarize(detail: OfferDetail): string {
  if (detail.productType === 'FLIGHT') {
    const o = detail.offer;
    const p = o.passengers;
    const pax = [
      `${p.adults} yetişkin`,
      p.children ? `${p.children} çocuk` : '',
      p.infants ? `${p.infants} bebek` : '',
    ]
      .filter(Boolean)
      .join(', ');
    return `${cityOf(o.itinerary.origin)} (${o.itinerary.origin}) → ${cityOf(o.itinerary.destination)} (${o.itinerary.destination}), ${formatDay(o.itinerary.departureLocal)}, ${pax}`;
  }
  const o = detail.offer;
  const name = detail.hotel?.name ?? 'Otel';
  return `${name}, ${formatDayRange(o.stay.checkIn, o.stay.checkOut, { weekday: true })}, ${o.stay.nights} gece`;
}

function bump(m: Money, pct: number): Money {
  const raw = Math.round(m.amountMinor * (1 + pct / 100));
  return { amountMinor: Math.ceil(raw / 100) * 100, currency: m.currency };
}

export function createMockBookingApi(deps: MockDeps): MockBookingApi {
  const now = deps.now ?? (() => Date.now());
  const iso = (t = now()) => new Date(t).toISOString();
  const keys = new IdempotencyKeys(deps.uuid, () => Promise.resolve());
  let dbPromise: Promise<MockDb> | null = null;

  const db = () => {
    if (!dbPromise) dbPromise = deps.storage.load().then((d) => d ?? emptyDb());
    return dbPromise;
  };
  const save = async () => deps.storage.save(await db());
  const id = (prefix: string) => `${prefix}_${deps.uuid().replace(/-/g, '').slice(0, 20)}`;

  async function currentUser(required: true): Promise<MockUser>;
  async function currentUser(required: false): Promise<MockUser | null>;
  async function currentUser(required: boolean): Promise<MockUser | null> {
    const token = deps.getAccessToken();
    const d = await db();
    const userId = token ? d.access[token] : undefined;
    const user = userId ? (d.users.find((u) => u.id === userId) ?? null) : null;
    if (required && !user) throw problem(401, 'UNAUTHORIZED', 'Oturum gerekli veya süresi doldu');
    return user;
  }

  const publicUser = (u: MockUser): User => {
    const { passwordHash: _ph, ...rest } = u;
    return rest;
  };

  async function issueTokens(user: MockUser): Promise<AuthTokens> {
    const d = await db();
    const accessToken = `mock-access.${deps.uuid()}`;
    const refreshToken = `mock-refresh.${deps.uuid()}`;
    d.access[accessToken] = user.id;
    d.refresh[refreshToken] = user.id;
    await save();
    return { accessToken, refreshToken, expiresIn: 900, user: publicUser(user) };
  }

  function apply(rec: BookingRecord, e: Omit<ScheduledEvent, 'at'>, at: number) {
    const b = rec.booking;
    b.status = e.status;
    if (e.paymentStatus) b.paymentStatus = e.paymentStatus;
    if (e.providerReference) b.providerReference = e.providerReference;
    b.isConfirmed = CONFIRMED_STATES.includes(b.status) && !!b.providerReference;
    b.updatedAt = iso(at);
    b.timeline.push({ status: e.status, at: iso(at), note: e.note });
  }

  async function advance(rec: BookingRecord): Promise<boolean> {
    const t = now();
    let changed = false;
    while (rec.events.length && rec.events[0]!.at <= t) {
      const e = rec.events.shift()!;
      apply(rec, e, e.at);
      if (e.notify && rec.ownerUserId) {
        (await db()).notifications.unshift({
          id: id('nt'),
          userId: rec.ownerUserId,
          channel: 'EMAIL',
          template: e.notify.template,
          subject: e.notify.subject,
          bookingId: rec.booking.id,
          mock: true,
          createdAt: iso(e.at),
        });
      }
      changed = true;
    }
    if (
      rec.booking.status === 'AWAITING_PAYMENT' &&
      rec.booking.expiresAt &&
      Date.parse(rec.booking.expiresAt) < t
    ) {
      apply(rec, { status: 'EXPIRED', note: 'Ödeme süresi doldu; rezervasyon düştü.' }, t);
      changed = true;
    }
    return changed;
  }

  async function findAuthorized(bookingId: string, guestToken?: string | null) {
    const d = await db();
    const rec = d.bookings.find((r) => r.booking.id === bookingId);
    const user = await currentUser(false);
    if (!user && !guestToken)
      throw problem(401, 'UNAUTHORIZED', 'Oturum veya misafir jetonu gerekli');
    const allowed =
      rec &&
      ((user && rec.ownerUserId === user.id) || (guestToken && rec.guestToken === guestToken));
    if (!rec || !allowed) throw problem(404, 'BOOKING_NOT_FOUND', 'Rezervasyon bulunamadı');
    if (await advance(rec)) await save();
    return rec;
  }

  const snapshot = (rec: BookingRecord): Booking => clone(rec.booking);

  /** Canlı istemciyle aynı anahtar yönetimi (kapsam = işlem + gövde parmak izi). */
  async function idempotent<T>(scope: string, body: unknown, fn: () => Promise<T>): Promise<T> {
    return keys.run(`${scope}|${stableStringify(body)}`, () => fn(), { retries: 0 });
  }

  return {
    mode: 'mock',

    async register(body) {
      const errors: { path: string; message: string }[] = [];
      if (!EMAIL_RE.test(body.email))
        errors.push({ path: 'email', message: 'Geçerli bir e-posta adresi girin.' });
      if (body.password.length < 10)
        errors.push({ path: 'password', message: 'Parola en az 10 karakter olmalı.' });
      if (body.fullName.trim().length < 2)
        errors.push({ path: 'fullName', message: 'Ad soyad en az 2 karakter olmalı.' });
      if (body.phone && !PHONE_RE.test(body.phone))
        errors.push({ path: 'phone', message: 'Telefon +90… biçiminde olmalı.' });
      if (body.kvkkConsent !== true)
        errors.push({
          path: 'kvkkConsent',
          message: 'KVKK aydınlatma metnini onaylamanız gerekiyor.',
        });
      if (errors.length) throw validation(errors);
      const d = await db();
      const email = body.email.trim().toLowerCase();
      if (d.users.some((u) => u.email === email))
        throw problem(409, 'EMAIL_TAKEN', 'Bu e-posta adresiyle zaten bir hesap var');
      const user: MockUser = {
        id: id('usr'),
        email,
        fullName: body.fullName.trim(),
        ...(body.phone ? { phone: body.phone } : {}),
        roles: ['CUSTOMER'],
        createdAt: iso(),
        passwordHash: await deps.hash(`${email}:${body.password}`),
      };
      d.users.push(user);
      return issueTokens(user);
    },

    async login(body) {
      const d = await db();
      const email = body.email.trim().toLowerCase();
      const user = d.users.find((u) => u.email === email);
      if (!user || user.passwordHash !== (await deps.hash(`${email}:${body.password}`)))
        throw problem(401, 'INVALID_CREDENTIALS', 'E-posta veya parola hatalı');
      return issueTokens(user);
    },

    async refresh(body) {
      const d = await db();
      const userId = d.refresh[body.refreshToken];
      const user = userId && d.users.find((u) => u.id === userId);
      if (!user)
        throw problem(
          401,
          'INVALID_REFRESH_TOKEN',
          'Oturum yenilenemedi; lütfen yeniden giriş yapın',
        );
      delete d.refresh[body.refreshToken];
      return issueTokens(user);
    },

    async logout(body) {
      const d = await db();
      delete d.refresh[body.refreshToken];
      const token = deps.getAccessToken();
      if (token) delete d.access[token];
      await save();
    },

    async getMe() {
      return publicUser(await currentUser(true));
    },

    async listMyNotifications(query) {
      const user = await currentUser(true);
      const d = await db();
      for (const r of d.bookings.filter((b) => b.ownerUserId === user.id)) await advance(r);
      await save();
      const items = d.notifications
        .filter((n) => n.userId === user.id)
        .slice(0, query?.limit ?? 20)
        .map(({ userId: _u, ...n }) => n);
      return { items, nextCursor: null };
    },

    async listMyBookings(query) {
      const user = await currentUser(true);
      const d = await db();
      const mine = d.bookings.filter((r) => r.ownerUserId === user.id);
      for (const r of mine) await advance(r);
      await save();
      const items = mine
        .map(snapshot)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, query?.limit ?? 20);
      return { items, nextCursor: null };
    },

    async getBooking(bookingId, guestToken) {
      return snapshot(await findAuthorized(bookingId, guestToken));
    },

    async createBooking(body) {
      return idempotent('createBooking', body, async () => {
        const errors: { path: string; message: string }[] = [];
        if (!OFFER_ID_RE.test(body.offerId))
          errors.push({ path: 'offerId', message: 'Teklif kimliği geçersiz.' });
        if (!EMAIL_RE.test(body.contact.email))
          errors.push({ path: 'contact.email', message: 'Geçerli bir e-posta adresi girin.' });
        if (!PHONE_RE.test(body.contact.phone))
          errors.push({ path: 'contact.phone', message: 'Telefon +90… biçiminde olmalı.' });
        if (body.offerId.startsWith('fo_') && !body.travellers?.length)
          errors.push({
            path: 'travellers',
            message: 'Uçuş rezervasyonunda yolcu bilgisi zorunlu.',
          });
        if (body.offerId.startsWith('ro_') && !body.guests?.length)
          errors.push({ path: 'guests', message: 'Otel rezervasyonunda konuk bilgisi zorunlu.' });
        if (errors.length) throw validation(errors);

        const detail = await deps.catalog.getOffer(body.offerId);
        if (detail.productType === 'FLIGHT' && body.travellers) {
          const p = detail.offer.passengers;
          if (body.travellers.length !== p.adults + p.children + p.infants)
            throw validation([
              {
                path: 'travellers',
                message: 'Yolcu sayısı teklifteki yolcu sayısıyla aynı olmalı.',
              },
            ]);
        }
        const settings = await deps.settings();
        const user = await currentUser(false);
        const t = now();
        const offerTotal = detail.offer.price.total;
        let newTotal: Money | null = null;
        if (settings.priceChange === 'auto') {
          const rp = await deps.catalog.repriceOffer(body.offerId);
          if (rp.status === 'SOLD_OUT')
            throw problem(409, 'OFFER_SOLD_OUT', 'Bu teklif için yer kalmadı');
          if (rp.status === 'PRICE_CHANGED' && rp.currentPrice) newTotal = rp.currentPrice;
        } else if (settings.priceChange === 'force' || settings.priceChange === 'force_twice') {
          newTotal = bump(offerTotal, 6);
        }
        const createdAt = iso(t);
        const bookingId = `bk_${deps.uuid().replace(/-/g, '').slice(0, 24)}`;
        const guestToken = user ? null : `mock-guest.${deps.uuid()}`;
        const refundability =
          detail.productType === 'FLIGHT'
            ? detail.offer.fare.refundability
            : detail.offer.cancellation.refundability;
        const penaltyPercent =
          detail.productType === 'FLIGHT'
            ? (detail.offer.fare.refundPenaltyPercent ?? 100)
            : detail.offer.cancellation.penaltyPercent;
        const rec: BookingRecord = {
          booking: {
            id: bookingId,
            productType: detail.productType,
            offerId: body.offerId,
            status: 'DRAFT',
            isConfirmed: false,
            providerReference: null,
            provider: detail.offer.provider,
            total: offerTotal,
            priceChange: null,
            priceVerifiedAt: createdAt,
            paymentStatus: 'NONE',
            paymentFlow: 'AUTHORIZE_THEN_CAPTURE',
            summary: summarize(detail),
            timeline: [
              { status: 'DRAFT', at: createdAt, note: 'Rezervasyon taslağı oluşturuldu.' },
            ],
            expiresAt: iso(t + PAYMENT_WINDOW_MS),
            createdAt,
            updatedAt: createdAt,
          },
          ownerUserId: user?.id ?? null,
          guestToken,
          acceptAttempts: 0,
          refundability,
          penaltyPercent,
          events: [],
        };
        apply(
          rec,
          {
            status: 'REPRICING',
            note: 'Fiyat ve yer durumu sağlayıcıda (test) yeniden doğrulanıyor.',
          },
          t,
        );
        if (newTotal && newTotal.amountMinor !== offerTotal.amountMinor) {
          rec.booking.priceChange = {
            previousTotal: offerTotal,
            newTotal,
            detectedAt: createdAt,
            // API ile aynı: onay için son an rezervasyonun bekleme süresi (FG-13).
            ...(rec.booking.expiresAt ? { expiresAt: rec.booking.expiresAt } : {}),
          };
          rec.booking.total = newTotal;
          apply(
            rec,
            {
              status: 'PRICE_CHANGED',
              note: 'Sağlayıcı fiyatı değişti; yeni tutarın onayınız gerekiyor.',
            },
            t,
          );
        } else {
          apply(
            rec,
            { status: 'AWAITING_PAYMENT', note: 'Fiyat doğrulandı; ödeme bekleniyor.' },
            t,
          );
        }
        const d = await db();
        d.bookings.push(rec);
        await save();
        const out = snapshot(rec);
        return guestToken ? { ...out, guestAccessToken: guestToken } : out;
      });
    },

    async acceptPriceChange(bookingId, body, guestToken) {
      return idempotent(`acceptPrice:${bookingId}`, body, async () => {
        const rec = await findAuthorized(bookingId, guestToken);
        const b = rec.booking;
        if (b.status !== 'PRICE_CHANGED' || !b.priceChange)
          throw problem(
            409,
            'INVALID_BOOKING_STATE',
            'Bu rezervasyonda onay bekleyen fiyat değişikliği yok',
          );
        const settings = await deps.settings();
        if (settings.priceChange === 'force_twice' && rec.acceptAttempts === 0) {
          rec.acceptAttempts += 1;
          const again = bump(b.priceChange.newTotal, 2);
          b.priceChange = { ...b.priceChange, newTotal: again, detectedAt: iso() };
          b.total = again;
          b.updatedAt = iso();
          await save();
          throw problem(409, 'PRICE_CHANGED_AGAIN', 'Fiyat yeniden değişti', {
            detail:
              'Onayladığınız tutar güncel değil. Lütfen yeni tutarı kontrol edip tekrar onaylayın.',
            bookingStatus: b.status,
            currentTotal: again,
          });
        }
        if (
          body.acceptedTotal.amountMinor !== b.priceChange.newTotal.amountMinor ||
          body.acceptedTotal.currency !== b.priceChange.newTotal.currency
        ) {
          throw problem(409, 'PRICE_CHANGED_AGAIN', 'Fiyat yeniden değişti', {
            detail:
              'Onayladığınız tutar güncel değil. Lütfen yeni tutarı kontrol edip tekrar onaylayın.',
            bookingStatus: b.status,
            currentTotal: b.priceChange.newTotal,
          });
        }
        rec.acceptAttempts += 1;
        b.total = b.priceChange.newTotal;
        b.priceVerifiedAt = iso();
        b.expiresAt = iso(now() + PAYMENT_WINDOW_MS);
        apply(
          rec,
          { status: 'AWAITING_PAYMENT', note: 'Yeni fiyat onaylandı; ödeme bekleniyor.' },
          now(),
        );
        await save();
        return snapshot(rec);
      });
    },

    async createPaymentSession(bookingId, body, guestToken) {
      return idempotent(`paymentSession:${bookingId}`, body, async () => {
        if (!/^[a-z][a-z0-9+.-]*:\/\/?\S+$/i.test(body.returnUrl))
          throw validation([{ path: 'returnUrl', message: 'Dönüş adresi geçersiz.' }]);
        const rec = await findAuthorized(bookingId, guestToken);
        const b = rec.booking;
        if (b.status !== 'AWAITING_PAYMENT' && b.status !== 'PAYMENT_FAILED')
          throw problem(409, 'INVALID_BOOKING_STATE', 'Bu rezervasyon şu anda ödemeye uygun değil');
        if (!b.priceVerifiedAt || now() - Date.parse(b.priceVerifiedAt) > PRICE_TTL_MS) {
          // Sunucu gibi: fiyat sağlayıcıdan yeniden alınır (mock: değişmez), istemci rezervasyonu yeniden okur.
          b.priceVerifiedAt = iso();
          b.expiresAt = iso(now() + PAYMENT_WINDOW_MS);
          b.updatedAt = iso();
          await save();
          throw problem(409, 'PRICE_REVALIDATION_REQUIRED', 'Fiyat teyidi 15 dakikadan eski', {
            bookingStatus: b.status,
          });
        }
        const d = await db();
        const session: PaymentSessionRecord = {
          id: id('ps'),
          bookingId,
          returnUrl: body.returnUrl,
          amount: b.total,
          expiresAt: iso(now() + PRICE_TTL_MS),
          completed: false,
        };
        d.paymentSessions.push(session);
        if (b.status === 'PAYMENT_FAILED')
          apply(
            rec,
            { status: 'AWAITING_PAYMENT', note: 'Yeni ödeme denemesi başlatıldı.' },
            now(),
          );
        b.paymentStatus = 'PENDING';
        await save();
        return {
          id: session.id,
          bookingId,
          checkoutUrl: `https://sandbox-checkout.mock.invalid/${session.id}`,
          amount: session.amount,
          mode: 'sandbox',
          expiresAt: session.expiresAt,
        };
      });
    },

    async requestCancellation(bookingId, body, guestToken) {
      return idempotent(`cancellation:${bookingId}`, body, async () => {
        const rec = await findAuthorized(bookingId, guestToken);
        const b = rec.booking;
        const d = await db();
        const notAllowed = () =>
          problem(
            409,
            'CANCELLATION_NOT_ALLOWED',
            'Bu rezervasyon için iptal/değişiklik talebi açılamaz',
            {
              detail: `Rezervasyonun güncel durumu: ${b.status}. Açık bir talep varsa sonuçlanmasını bekleyin.`,
              bookingStatus: b.status,
            },
          );
        const open = d.cancellations.some(
          (c) => c.bookingId === bookingId && OPEN_REQUEST.includes(c.status),
        );
        const base = { id: id('cr'), bookingId, type: body.type, createdAt: iso() };
        const confirmed = b.isConfirmed && ['CAPTURED', 'FULFILLED'].includes(b.status);

        if (body.type === 'CHANGE') {
          // Sunucu gibi: yalnız kesinleşmiş rezervasyonda, operasyon incelemesine düşer; durum değişmez.
          if (!confirmed || open) throw notAllowed();
          const req: CancellationRequest = {
            ...base,
            status: 'IN_REVIEW',
            estimatedRefund: null,
            policySummary:
              'Değişiklik talepleri operasyon ekibince sağlayıcı kurallarına göre incelenir; ücret farkı olabilir.',
          };
          d.cancellations.push(req);
          await save();
          return req;
        }

        if (['AWAITING_PAYMENT', 'PAYMENT_FAILED', 'PRICE_CHANGED'].includes(b.status)) {
          // Ödeme öncesi iptal: tahsilat yok, doğrudan CANCELLED.
          const req: CancellationRequest = {
            ...base,
            status: 'COMPLETED',
            estimatedRefund: { amountMinor: 0, currency: b.total.currency },
            policySummary: 'Ödeme alınmadan iptal edildi; ücret yoktur.',
          };
          d.cancellations.push(req);
          rec.events = [];
          apply(rec, { status: 'CANCELLED', note: 'Ödeme alınmadan iptal edildi.' }, now());
          await save();
          return req;
        }

        if (!confirmed || open) throw notAllowed();
        const total = b.total;
        const { refundMinor, policySummary } = refundEstimate(rec);
        const req: CancellationRequest = {
          ...base,
          status: 'RECEIVED',
          estimatedRefund: { amountMinor: refundMinor, currency: total.currency },
          policySummary,
        };
        d.cancellations.push(req);
        const t = now();
        const s = await deps.settings();
        apply(rec, { status: 'CANCELLATION_REQUESTED', note: 'İptal talebiniz işleniyor.' }, t);
        rec.events =
          refundMinor > 0
            ? [
                {
                  at: t + s.stepMs,
                  status: 'VOID_OR_REFUND_PENDING',
                  paymentStatus: 'REFUND_PENDING',
                  note: 'Ödeme iadesi işleniyor (sandbox).',
                },
                {
                  at: t + s.stepMs * 2,
                  status: 'REFUNDED',
                  paymentStatus:
                    refundMinor < total.amountMinor ? 'PARTIALLY_REFUNDED' : 'REFUNDED',
                  note: 'İptal tamamlandı; iade yapıldı (sandbox).',
                  notify: { template: 'REFUND_ISSUED', subject: 'İptal ve iade tamamlandı' },
                },
              ]
            : [
                {
                  at: t + s.stepMs,
                  status: 'CANCELLED',
                  note: 'İptal tamamlandı; iade tutarı yok.',
                },
              ];
        await save();
        return req;
      });
    },

    async getCancellationQuote(bookingId, guestToken) {
      const rec = await findAuthorized(bookingId, guestToken);
      const b = rec.booking;
      const d = await db();
      const open = d.cancellations.some(
        (c) => c.bookingId === bookingId && OPEN_REQUEST.includes(c.status),
      );
      const base = { bookingId, quotedAt: iso(), total: b.total };
      if (['AWAITING_PAYMENT', 'PAYMENT_FAILED', 'PRICE_CHANGED'].includes(b.status)) {
        return {
          ...base,
          cancellable: true,
          estimatedRefund: { amountMinor: 0, currency: b.total.currency },
          policySummary: 'Ödeme yapılmadığı için iptal ücretsizdir; iade edilecek tutar yoktur.',
        };
      }
      if (['CAPTURED', 'FULFILLED'].includes(b.status) && !open) {
        const { refundMinor, policySummary } = refundEstimate(rec);
        return {
          ...base,
          cancellable: true,
          estimatedRefund: { amountMinor: refundMinor, currency: b.total.currency },
          policySummary,
        };
      }
      return {
        ...base,
        cancellable: false,
        estimatedRefund: null,
        policySummary: open
          ? 'Bu rezervasyon için açık bir talep var; sonucu bildirilecek.'
          : 'Rezervasyonun şu anki durumunda iptal talebi oluşturulamaz.',
      };
    },

    async listCancellationRequests(bookingId, guestToken) {
      await findAuthorized(bookingId, guestToken);
      const d = await db();
      return {
        items: d.cancellations
          .filter((c) => c.bookingId === bookingId)
          .reverse()
          .map(clone),
      };
    },

    async getCheckout(sessionId) {
      const d = await db();
      const session = d.paymentSessions.find((s) => s.id === sessionId);
      const rec = session && d.bookings.find((r) => r.booking.id === session.bookingId);
      if (!session || !rec)
        throw problem(404, 'PAYMENT_SESSION_NOT_FOUND', 'Ödeme oturumu bulunamadı');
      return { session, booking: clone(rec.booking) };
    },

    async completeCheckout(sessionId, outcome) {
      const d = await db();
      const session = d.paymentSessions.find((s) => s.id === sessionId);
      const rec = session && d.bookings.find((r) => r.booking.id === session.bookingId);
      if (!session || !rec)
        throw problem(404, 'PAYMENT_SESSION_NOT_FOUND', 'Ödeme oturumu bulunamadı');
      if (session.completed) return { returnUrl: session.returnUrl };
      session.completed = true;
      const s = await deps.settings();
      const t = now();
      const ref = `MCK${deps.uuid().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
      const ev = (offset: number, e: Omit<ScheduledEvent, 'at'>): ScheduledEvent => ({
        at: t + offset,
        ...e,
      });
      switch (outcome) {
        case 'declined':
        case 'three_ds_failed':
          apply(
            rec,
            {
              status: 'PAYMENT_FAILED',
              paymentStatus: 'FAILED',
              note:
                outcome === 'declined'
                  ? 'Banka ödemeyi reddetti. Kartınızdan tutar çekilmedi.'
                  : '3D Secure doğrulaması tamamlanamadı. Kartınızdan tutar çekilmedi.',
            },
            t,
          );
          rec.events = [];
          if (rec.ownerUserId)
            d.notifications.unshift({
              id: id('nt'),
              userId: rec.ownerUserId,
              channel: 'EMAIL',
              template: 'PAYMENT_FAILED',
              subject: 'Ödemeniz tamamlanamadı',
              bookingId: rec.booking.id,
              mock: true,
              createdAt: iso(t),
            });
          break;
        case 'success':
        case 'success_late_confirm': {
          const confirmAt = outcome === 'success' ? s.stepMs * 2 : s.lateConfirmMs;
          apply(
            rec,
            {
              status: 'PAYMENT_AUTHORIZED',
              paymentStatus: 'AUTHORIZED',
              note: 'Ödeme için provizyon alındı (sandbox).',
            },
            t,
          );
          rec.events = [
            ev(s.stepMs, {
              status: 'BOOKING_PENDING',
              note: 'Sağlayıcıdan (test) kesin onay bekleniyor.',
            }),
            ev(confirmAt, {
              status: 'CONFIRMED',
              providerReference: ref,
              note: `Sağlayıcı rezervasyonu onayladı. Rezervasyon kodu: ${ref}`,
            }),
            ev(confirmAt + s.stepMs, {
              status: 'CAPTURED',
              paymentStatus: 'CAPTURED',
              note: 'Tahsilat tamamlandı (sandbox).',
              notify: {
                template: 'BOOKING_CONFIRMED',
                subject: `Rezervasyonunuz kesinleşti (${ref})`,
              },
            }),
            ev(confirmAt + s.stepMs * 2, {
              status: 'FULFILLED',
              note: 'E-bilet/voucher e-posta ile gönderildi (test).',
            }),
          ];
          break;
        }
        case 'success_booking_failed':
          rec.booking.paymentFlow = 'CAPTURE_THEN_COMPENSATE';
          apply(
            rec,
            {
              status: 'PAYMENT_AUTHORIZED',
              paymentStatus: 'CAPTURED',
              note: 'Ödeme alındı (sandbox).',
            },
            t,
          );
          rec.events = [
            ev(s.stepMs, {
              status: 'BOOKING_PENDING',
              note: 'Sağlayıcıdan (test) kesin onay bekleniyor.',
            }),
            ev(s.stepMs * 2, {
              status: 'BOOKING_FAILED',
              note: 'Sağlayıcı rezervasyonu yapamadı.',
            }),
            ev(s.stepMs * 3, {
              status: 'VOID_OR_REFUND_PENDING',
              paymentStatus: 'REFUND_PENDING',
              note: 'Ödemeniz iade ediliyor.',
            }),
            ev(s.stepMs * 4, {
              status: 'REFUNDED',
              paymentStatus: 'REFUNDED',
              note: 'Tutarın tamamı iade edildi (sandbox). Bankanıza yansıması birkaç iş günü sürebilir.',
              notify: { template: 'REFUND_ISSUED', subject: 'Ödemeniz iade edildi' },
            }),
          ];
          break;
      }
      await save();
      return { returnUrl: session.returnUrl };
    },

    async reset() {
      const d = await db();
      Object.assign(d, emptyDb());
      await save();
    },
  };
}
