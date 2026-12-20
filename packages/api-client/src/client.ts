import createClient, { type Client } from 'openapi-fetch';
import { ApiError, isProblem, parseRetryAfter } from './errors';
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
  const headers = res.response.headers;
  throw new ApiError(res.response.status, problem, undefined, {
    requestId: headers?.get?.('X-Request-Id') ?? null,
    retryAfterSeconds: parseRetryAfter(headers?.get?.('Retry-After')),
  });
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
  /** İptal öncesi tahmini iade ve koşul özeti (FG-20). */
  getCancellationQuote(bookingId: string, guestToken?: string | null): Promise<T.CancellationQuote>;
  /** Rezervasyonun iptal/değişiklik talepleri (en yenisi önce). */
  listCancellationRequests(
    bookingId: string,
    guestToken?: string | null,
  ): Promise<T.CancellationRequestList>;
}

/** Personel MFA uçları (TOTP kurulum, etkinleştirme, doğrulama). */
export interface MfaApi {
  startMfaSetup(): Promise<T.MfaSetup>;
  activateMfa(body: T.MfaCodeRequest): Promise<T.MfaActivation>;
  verifyMfa(body: T.MfaVerifyRequest): Promise<T.AuthTokens>;
  regenerateRecoveryCodes(): Promise<T.RecoveryCodes>;
}

export interface AdminBookingQuery {
  status?: string;
  productType?: 'FLIGHT' | 'HOTEL';
  q?: string;
  createdFrom?: string;
  createdTo?: string;
  cursor?: string;
  limit?: number;
}

export type AdminAuditQuery = NonNullable<
  paths['/admin/audit-events']['get']['parameters']['query']
>;

/** Backoffice (`/admin`) uçları. Yetki: erişim jetonu + personel rolü + MFA (`amr` içinde `otp`). */
export interface AdminApi {
  searchBookings(query?: AdminBookingQuery): Promise<T.AdminBookingList>;
  getBooking(bookingId: string): Promise<T.AdminBookingDetail>;
  manualReviewQueue(query?: { cursor?: string; limit?: number }): Promise<T.ManualReviewQueue>;
  resolveBooking(bookingId: string, body: T.ResolveBookingRequest): Promise<T.AdminBookingDetail>;
  requestRefund(bookingId: string, body: T.StaffRefundRequest): Promise<T.AdminRefund>;
  listRefunds(query?: {
    status?: string;
    cursor?: string;
    limit?: number;
  }): Promise<T.AdminRefundList>;
  approveRefund(refundId: string, body: T.StaffNoteRequest): Promise<T.AdminRefund>;
  rejectRefund(refundId: string, body: T.StaffNoteRequest): Promise<T.AdminRefund>;
  listCancellationRequests(query?: {
    status?: string;
    type?: 'CANCEL' | 'CHANGE';
    cursor?: string;
    limit?: number;
  }): Promise<T.AdminCancellationRequestList>;
  decideCancellationRequest(
    requestId: string,
    body: T.CancellationDecisionRequest,
  ): Promise<T.AdminCancellationRequest>;
  providers(): Promise<T.AdminProvidersResponse>;
  reconciliation(query: { from: string; to: string }): Promise<T.ReconciliationReport>;
  auditEvents(query?: AdminAuditQuery): Promise<T.AuditEventList>;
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

export type FirsatmeydaniApi = CatalogApi &
  BookingApi &
  MfaApi & { admin: AdminApi; raw: Client<paths> };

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

  const admin: AdminApi = {
    searchBookings: (query) => call(() => raw.GET('/admin/bookings', { params: { query } })),
    getBooking: (bookingId) =>
      call(() => raw.GET('/admin/bookings/{bookingId}', { params: { path: { bookingId } } })),
    manualReviewQueue: (query) =>
      call(() => raw.GET('/admin/manual-review', { params: { query } })),
    resolveBooking: (bookingId, body) =>
      call(() =>
        raw.POST('/admin/bookings/{bookingId}/resolution', {
          body,
          params: { path: { bookingId } },
        }),
      ),
    requestRefund: (bookingId, body) =>
      call(() =>
        raw.POST('/admin/bookings/{bookingId}/refunds', { body, params: { path: { bookingId } } }),
      ),
    listRefunds: (query) => call(() => raw.GET('/admin/refunds', { params: { query } })),
    approveRefund: (refundId, body) =>
      call(() =>
        raw.POST('/admin/refunds/{refundId}/approve', { body, params: { path: { refundId } } }),
      ),
    rejectRefund: (refundId, body) =>
      call(() =>
        raw.POST('/admin/refunds/{refundId}/reject', { body, params: { path: { refundId } } }),
      ),
    listCancellationRequests: (query) =>
      call(() => raw.GET('/admin/cancellation-requests', { params: { query } })),
    decideCancellationRequest: (requestId, body) =>
      call(() =>
        raw.POST('/admin/cancellation-requests/{requestId}/decision', {
          body,
          params: { path: { requestId } },
        }),
      ),
    providers: () => call(() => raw.GET('/admin/providers')),
    reconciliation: (query) => call(() => raw.GET('/admin/reconciliation', { params: { query } })),
    auditEvents: (query) => call(() => raw.GET('/admin/audit-events', { params: { query } })),
  };

  return {
    raw,
    admin,
    startMfaSetup: () => call(() => raw.POST('/auth/mfa/setup')),
    activateMfa: (body) => call(() => raw.POST('/auth/mfa/activate', { body })),
    verifyMfa: (body) => call(() => raw.POST('/auth/mfa/verify', { body })),
    regenerateRecoveryCodes: () => call(() => raw.POST('/auth/mfa/recovery-codes')),
    getCancellationQuote: (bookingId, guestToken) =>
      call(() =>
        raw.GET('/bookings/{bookingId}/cancellation-quote', {
          params: { path: { bookingId } },
          headers: guestHeader(guestToken),
        }),
      ),
    listCancellationRequests: (bookingId, guestToken) =>
      call(() =>
        raw.GET('/bookings/{bookingId}/cancellation-requests', {
          params: { path: { bookingId } },
          headers: guestHeader(guestToken),
        }),
      ),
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
    listMyNotifications: (query) => call(() => raw.GET('/me/notifications', { params: { query } })),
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
        call(() => raw.POST('/bookings', { body, params: { header: { 'Idempotency-Key': key } } })),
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
