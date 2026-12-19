import createClient, { type Client } from 'openapi-fetch';
import { ApiError, isProblem } from './errors';
import { IdempotencyKeys, stableStringify, type IdempotencyOptions } from './idempotency';
import type { paths } from './generated/schema';
import type * as T from './types';

export interface ApiClientOptions {
  /** Örn. http://localhost:3000/v1 */
  baseUrl: string;
  /** Oturum varsa erişim jetonu (Bearer). */
  getAccessToken?: () => string | null | undefined;
  fetch?: typeof fetch;
  idempotency?: IdempotencyKeys;
  retry?: IdempotencyOptions;
}

type FetchResult<D> = { data?: D; error?: unknown; response: Response };

async function call<D>(promise: () => Promise<FetchResult<D>>): Promise<D> {
  let res: FetchResult<D>;
  try {
    res = await promise();
  } catch (err) {
    throw new ApiError(0, null, err instanceof Error ? err.message : 'Ağ hatası');
  }
  if (res.response.ok) return res.data as D;
  const problem = isProblem(res.error) ? res.error : null;
  throw new ApiError(res.response.status, problem);
}

function guestHeader(guestToken?: string | null): Record<string, string> {
  return guestToken ? { 'X-Guest-Access-Token': guestToken } : {};
}

/**
 * Rezervasyon/kimlik/ödeme uçlarının istemci arayüzü. Mobil uygulamadaki mock katman da bu arayüzü
 * uygular; `live` ↔ `mock` geçişi yalnız hangi uygulamanın verildiğidir.
 */
export interface BookingApi {
  register(body: T.RegisterRequest): Promise<T.AuthTokens>;
  login(body: T.LoginRequest): Promise<T.AuthTokens>;
  refresh(body: T.RefreshRequest): Promise<T.AuthTokens>;
  logout(body: T.RefreshRequest): Promise<void>;
  getMe(): Promise<T.User>;
  listMyNotifications(query?: { cursor?: string; limit?: number }): Promise<T.NotificationList>;
  createBooking(body: T.CreateBookingRequest): Promise<T.Booking>;
  listMyBookings(query?: { cursor?: string; limit?: number }): Promise<T.BookingList>;
  getBooking(bookingId: string, guestToken?: string | null): Promise<T.Booking>;
  acceptPriceChange(
    bookingId: string,
    body: T.AcceptPriceRequest,
    guestToken?: string | null,
  ): Promise<T.Booking>;
  createPaymentSession(
    bookingId: string,
    body: T.PaymentSessionRequest,
    guestToken?: string | null,
  ): Promise<T.PaymentSession>;
  requestCancellation(
    bookingId: string,
    body: T.CancellationRequestInput,
    guestToken?: string | null,
  ): Promise<T.CancellationRequest>;
}

/** Arama, teklif ve fırsat uçları (Aşama 2'de API'de hazır). */
export interface CatalogApi {
  searchFlights(body: T.FlightSearchRequest, signal?: AbortSignal): Promise<T.FlightSearchResponse>;
  searchHotels(body: T.HotelSearchRequest, signal?: AbortSignal): Promise<T.HotelSearchResponse>;
  getOffer(offerId: string): Promise<T.OfferDetail>;
  repriceOffer(offerId: string): Promise<T.RepriceResponse>;
  listDeals(query?: {
    type?: 'FLIGHT' | 'HOTEL';
    origin?: string;
    region?: string;
    limit?: number;
  }): Promise<T.DealListResponse>;
  getProvidersHealth(): Promise<T.ProvidersHealthResponse>;
}

export type FirsatmeydaniApi = CatalogApi & BookingApi & { raw: Client<paths> };

export function createApiClient(options: ApiClientOptions): FirsatmeydaniApi {
  const raw = createClient<paths>({
    baseUrl: options.baseUrl.replace(/\/$/, ''),
    fetch: options.fetch,
  });
  raw.use({
    onRequest({ request }) {
      const token = options.getAccessToken?.();
      if (token && !request.headers.has('Authorization')) {
        request.headers.set('Authorization', `Bearer ${token}`);
      }
      request.headers.set('Accept', 'application/json, application/problem+json');
      return request;
    },
  });
  const keys = options.idempotency ?? new IdempotencyKeys();
  const idem = <D>(scope: string, body: unknown, fn: (key: string) => Promise<D>) =>
    keys.run(`${scope}|${stableStringify(body)}`, fn, options.retry);

  return {
    raw,
    searchFlights: (body, signal) => call(() => raw.POST('/search/flights', { body, signal })),
    searchHotels: (body, signal) => call(() => raw.POST('/search/hotels', { body, signal })),
    getOffer: (offerId) =>
      call(() => raw.GET('/offers/{offerId}', { params: { path: { offerId } } })),
    repriceOffer: (offerId) =>
      call(() => raw.POST('/offers/{offerId}/reprice', { params: { path: { offerId } } })),
    listDeals: (query) => call(() => raw.GET('/deals', { params: { query } })),
    getProvidersHealth: () => call(() => raw.GET('/providers/health')),

    register: (body) => call(() => raw.POST('/auth/register', { body })),
    login: (body) => call(() => raw.POST('/auth/login', { body })),
    refresh: (body) => call(() => raw.POST('/auth/refresh', { body })),
    logout: async (body) => {
      await call(() => raw.POST('/auth/logout', { body }));
    },
    getMe: () => call(() => raw.GET('/me')),
    listMyNotifications: (query) =>
      call(() => raw.GET('/me/notifications', { params: { query } })),
    listMyBookings: (query) => call(() => raw.GET('/bookings', { params: { query } })),
    getBooking: (bookingId, guestToken) =>
      call(() =>
        raw.GET('/bookings/{bookingId}', {
          params: { path: { bookingId } },
          headers: guestHeader(guestToken),
        }),
      ),
    createBooking: (body) =>
      idem('createBooking', body, (key) =>
        call(() =>
          raw.POST('/bookings', { body, params: { header: { 'Idempotency-Key': key } } }),
        ),
      ),
    acceptPriceChange: (bookingId, body, guestToken) =>
      idem(`acceptPrice:${bookingId}`, body, (key) =>
        call(() =>
          raw.POST('/bookings/{bookingId}/accept-price', {
            body,
            params: { path: { bookingId }, header: { 'Idempotency-Key': key } },
            headers: guestHeader(guestToken),
          }),
        ),
      ),
    createPaymentSession: (bookingId, body, guestToken) =>
      idem(`paymentSession:${bookingId}`, body, (key) =>
        call(() =>
          raw.POST('/bookings/{bookingId}/payment-session', {
            body,
            params: { path: { bookingId }, header: { 'Idempotency-Key': key } },
            headers: guestHeader(guestToken),
          }),
        ),
      ),
    requestCancellation: (bookingId, body, guestToken) =>
      idem(`cancellation:${bookingId}`, body, (key) =>
        call(() =>
          raw.POST('/bookings/{bookingId}/cancellation-requests', {
            body,
            params: { path: { bookingId }, header: { 'Idempotency-Key': key } },
            headers: guestHeader(guestToken),
          }),
        ),
      ),
  };
}
