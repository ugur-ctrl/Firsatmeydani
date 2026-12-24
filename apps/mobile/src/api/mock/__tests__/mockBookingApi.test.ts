import {
  ApiError,
  type CreateBookingRequest,
  type RepriceResponse,
} from '@firsatmeydani/api-client';
import { tr } from '@/i18n/tr';
import { flight, flightDetail, room, hotelDetail, tl } from '@/test/fixtures';
import { createMockBookingApi, type MockDb } from '../mockBookingApi';
import { DEFAULT_MOCK_SETTINGS, type MockSettings } from '../settings';

function setup(settings: Partial<MockSettings> = {}, reprice?: Partial<RepriceResponse>) {
  let t = Date.parse('2026-12-18T10:00:00.000Z');
  let n = 0;
  let stored: MockDb | null = null;
  let token: string | null = null;
  const f = flight({ total: 250000 });
  const r = room({ total: 900000 });
  const catalog = {
    getOffer: jest.fn(async (id: string) =>
      id.startsWith('fo_') ? flightDetail(f) : hotelDetail(r),
    ),
    repriceOffer: jest.fn(
      async (): Promise<RepriceResponse> =>
        ({ status: 'CONFIRMED', currentPrice: f.price.total, ...reprice }) as RepriceResponse,
    ),
  };
  const api = createMockBookingApi({
    catalog: catalog as never,
    storage: {
      load: async () => stored,
      save: async (d) => {
        stored = JSON.parse(JSON.stringify(d)) as MockDb;
      },
    },
    settings: async () => ({ ...DEFAULT_MOCK_SETTINGS, ...settings }),
    getAccessToken: () => token,
    uuid: () =>
      `${(++n).toString(16).padStart(8, '0')}-abcd-4000-8000-${n.toString(16).padStart(12, '0')}`,
    // Gerçekte expo-crypto SHA-256; testte geri döndürülemez basit bir özet yeterli.
    hash: async (s) => `h:${[...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)}`,
    now: () => t,
  });
  const body: CreateBookingRequest = {
    offerId: f.offerId,
    contact: { email: 'ayse@example.com', phone: '+905551234567' },
    travellers: [{ type: 'ADT', firstName: 'Ayşe', lastName: 'Yılmaz', birthDate: '1990-02-01' }],
  };
  return {
    api,
    catalog,
    body,
    f,
    r,
    tick: (ms: number) => (t += ms),
    setToken: (v: string | null) => (token = v),
    stored: () => stored,
  };
}

async function codeOf(p: Promise<unknown>): Promise<string | undefined> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError);
    return (e as ApiError).code;
  }
  throw new Error('hata bekleniyordu');
}

describe('mock rezervasyon API — sözleşme senaryoları', () => {
  it('fiyat değişmezse AWAITING_PAYMENT, misafire guestAccessToken verilir', async () => {
    const s = setup({ priceChange: 'none' });
    const b = await s.api.createBooking(s.body);
    expect(b.status).toBe('AWAITING_PAYMENT');
    expect(b.isConfirmed).toBe(false);
    expect(b.guestAccessToken).toMatch(/^mock-guest\./);
    expect(b.total).toEqual(s.f.price.total);
    // misafir jetonu olmadan erişim yok
    expect(await codeOf(s.api.getBooking(b.id))).toBe('UNAUTHORIZED');
    expect(await codeOf(s.api.getBooking(b.id, 'yanlis'))).toBe('BOOKING_NOT_FOUND');
    expect((await s.api.getBooking(b.id, b.guestAccessToken)).id).toBe(b.id);
  });

  it('auto: gerçek reprice SOLD_OUT ise 409 OFFER_SOLD_OUT', async () => {
    const s = setup({ priceChange: 'auto' }, { status: 'SOLD_OUT', currentPrice: null });
    expect(await codeOf(s.api.createBooking(s.body))).toBe('OFFER_SOLD_OUT');
    expect(s.catalog.repriceOffer).toHaveBeenCalledWith(s.f.offerId);
  });

  it('auto: reprice PRICE_CHANGED → booking PRICE_CHANGED', async () => {
    const s = setup({ priceChange: 'auto' }, { status: 'PRICE_CHANGED', currentPrice: tl(260000) });
    const b = await s.api.createBooking(s.body);
    expect(b.status).toBe('PRICE_CHANGED');
    expect(b.priceChange?.newTotal).toEqual(tl(260000));
  });

  it('force: PRICE_CHANGED → accept-price → AWAITING_PAYMENT', async () => {
    const s = setup({ priceChange: 'force' });
    const b = await s.api.createBooking(s.body);
    expect(b.status).toBe('PRICE_CHANGED');
    expect(b.priceChange!.previousTotal).toEqual(tl(250000));
    expect(b.priceChange!.newTotal).toEqual(tl(265000));
    // yanlış tutar onaylanamaz
    expect(
      await codeOf(
        s.api.acceptPriceChange(b.id, { acceptedTotal: tl(250000) }, b.guestAccessToken),
      ),
    ).toBe('PRICE_CHANGED_AGAIN');
    const ok = await s.api.acceptPriceChange(
      b.id,
      { acceptedTotal: b.priceChange!.newTotal },
      b.guestAccessToken,
    );
    expect(ok.status).toBe('AWAITING_PAYMENT');
    expect(ok.total).toEqual(tl(265000));
  });

  it('force_twice: ilk onay 409 PRICE_CHANGED_AGAIN, yeni tutar rezervasyondan okunur ve onaylanır', async () => {
    const s = setup({ priceChange: 'force_twice' });
    const b = await s.api.createBooking(s.body);
    const first = b.priceChange!.newTotal;
    let current: unknown;
    try {
      await s.api.acceptPriceChange(b.id, { acceptedTotal: first }, b.guestAccessToken);
    } catch (e) {
      expect((e as ApiError).code).toBe('PRICE_CHANGED_AGAIN');
      current = (e as ApiError).problem?.currentTotal;
    }
    const again = await s.api.getBooking(b.id, b.guestAccessToken);
    expect(again.status).toBe('PRICE_CHANGED');
    expect(again.priceChange!.newTotal.amountMinor).toBeGreaterThan(first.amountMinor);
    expect(current).toEqual(again.priceChange!.newTotal); // sözleşme: problem gövdesinde currentTotal
    const ok = await s.api.acceptPriceChange(
      b.id,
      { acceptedTotal: again.priceChange!.newTotal },
      b.guestAccessToken,
    );
    expect(ok.status).toBe('AWAITING_PAYMENT');
  });

  it('ödeme başarılı: PAYMENT_AUTHORIZED → BOOKING_PENDING → CONFIRMED (isConfirmed) → CAPTURED', async () => {
    const s = setup({ priceChange: 'none', stepMs: 1000 });
    const b = await s.api.createBooking(s.body);
    const g = b.guestAccessToken;
    const ps = await s.api.createPaymentSession(b.id, { returnUrl: 'http://localhost:8091/x' }, g);
    expect(ps.mode).toBe('sandbox');
    expect(ps.checkoutUrl).toMatch(/^https:\/\/sandbox-checkout\.mock\.invalid\//);
    expect(ps.amount).toEqual(b.total);
    await s.api.completeCheckout(ps.id, 'success');

    let cur = await s.api.getBooking(b.id, g);
    expect(cur.status).toBe('PAYMENT_AUTHORIZED');
    expect(cur.isConfirmed).toBe(false);
    s.tick(1000);
    cur = await s.api.getBooking(b.id, g);
    expect(cur.status).toBe('BOOKING_PENDING');
    expect(cur.isConfirmed).toBe(false);
    s.tick(1000);
    cur = await s.api.getBooking(b.id, g);
    expect(cur.status).toBe('CONFIRMED');
    expect(cur.isConfirmed).toBe(true);
    expect(cur.providerReference).toMatch(/^MCK/);
    s.tick(1000);
    cur = await s.api.getBooking(b.id, g);
    expect(cur.status).toBe('CAPTURED');
    expect(cur.paymentStatus).toBe('CAPTURED');
    expect(cur.timeline.map((e) => e.status)).toEqual([
      'DRAFT',
      'REPRICING',
      'AWAITING_PAYMENT',
      'PAYMENT_AUTHORIZED',
      'BOOKING_PENDING',
      'CONFIRMED',
      'CAPTURED',
    ]);
  });

  it('geç onay: BOOKING_PENDING uzun süre kalır, sonra kesinleşir', async () => {
    const s = setup({ priceChange: 'none', stepMs: 1000, lateConfirmMs: 20000 });
    const b = await s.api.createBooking(s.body);
    const g = b.guestAccessToken;
    const ps = await s.api.createPaymentSession(b.id, { returnUrl: 'firsatmeydani://x' }, g);
    await s.api.completeCheckout(ps.id, 'success_late_confirm');
    s.tick(10000);
    expect((await s.api.getBooking(b.id, g)).status).toBe('BOOKING_PENDING');
    s.tick(10000);
    const cur = await s.api.getBooking(b.id, g);
    expect(cur.status).toBe('CONFIRMED');
    expect(cur.isConfirmed).toBe(true);
  });

  it('sağlayıcı başarısız: BOOKING_FAILED → iade, asla kesinleşmez', async () => {
    const s = setup({ priceChange: 'none', stepMs: 1000 });
    const b = await s.api.createBooking(s.body);
    const g = b.guestAccessToken;
    const ps = await s.api.createPaymentSession(b.id, { returnUrl: 'firsatmeydani://x' }, g);
    await s.api.completeCheckout(ps.id, 'success_booking_failed');
    s.tick(60000);
    const cur = await s.api.getBooking(b.id, g);
    expect(cur.status).toBe('REFUNDED');
    expect(cur.paymentStatus).toBe('REFUNDED');
    expect(cur.isConfirmed).toBe(false);
    expect(cur.timeline.map((e) => e.status)).toContain('BOOKING_FAILED');
    expect(cur.timeline.map((e) => e.status)).toContain('VOID_OR_REFUND_PENDING');
  });

  it.each(['insufficient_funds', 'declined', 'three_ds_failed', 'cancelled'] as const)(
    'ret nedeni zaman çizelgesinde görünür: %s',
    async (outcome) => {
      const s = setup({ priceChange: 'none' });
      const b = await s.api.createBooking(s.body);
      const g = b.guestAccessToken;
      const ps = await s.api.createPaymentSession(b.id, { returnUrl: 'firsatmeydani://x' }, g);
      await s.api.completeCheckout(ps.id, outcome);
      const cur = await s.api.getBooking(b.id, g);
      expect(cur.status).toBe('PAYMENT_FAILED');
      expect(cur.timeline.at(-1)!.note).toBe(tr.sandbox.failed[outcome]);
    },
  );

  it('ödeme reddi: PAYMENT_FAILED, yeniden ödeme oturumu açılabilir', async () => {
    const s = setup({ priceChange: 'none' });
    const b = await s.api.createBooking(s.body);
    const g = b.guestAccessToken;
    const ps = await s.api.createPaymentSession(b.id, { returnUrl: 'firsatmeydani://x' }, g);
    await s.api.completeCheckout(ps.id, 'declined');
    const cur = await s.api.getBooking(b.id, g);
    expect(cur.status).toBe('PAYMENT_FAILED');
    expect(cur.paymentStatus).toBe('FAILED');
    const ps2 = await s.api.createPaymentSession(b.id, { returnUrl: 'firsatmeydani://y' }, g);
    expect(ps2.id).not.toBe(ps.id);
    expect((await s.api.getBooking(b.id, g)).status).toBe('AWAITING_PAYMENT');
  });

  it('fiyat teyidi 15 dakikadan eskiyse ödeme oturumu 409 PRICE_REVALIDATION_REQUIRED', async () => {
    const s = setup({ priceChange: 'none' });
    const b = await s.api.createBooking(s.body);
    s.tick(16 * 60 * 1000);
    expect(
      await codeOf(
        s.api.createPaymentSession(b.id, { returnUrl: 'firsatmeydani://x' }, b.guestAccessToken),
      ),
    ).toBe('PRICE_REVALIDATION_REQUIRED');
    // sunucu gibi fiyat yeniden teyit edildi: yeni oturum açılabilir
    const ps = await s.api.createPaymentSession(
      b.id,
      { returnUrl: 'firsatmeydani://x' },
      b.guestAccessToken,
    );
    expect(ps.mode).toBe('sandbox');
  });

  it('ödeme öncesi iptal: doğrudan CANCELLED, ücret yok; değişiklik talebi açılamaz', async () => {
    const s = setup({ priceChange: 'none' });
    const b = await s.api.createBooking(s.body);
    const g = b.guestAccessToken;
    expect(
      await codeOf(s.api.requestCancellation(b.id, { type: 'CHANGE', reason: 'PLAN_CHANGED' }, g)),
    ).toBe('CANCELLATION_NOT_ALLOWED');
    const req = await s.api.requestCancellation(
      b.id,
      { type: 'CANCEL', reason: 'PLAN_CHANGED' },
      g,
    );
    expect(req.status).toBe('COMPLETED');
    expect(req.estimatedRefund).toEqual(tl(0));
    expect((await s.api.getBooking(b.id, g)).status).toBe('CANCELLED');
  });

  it('kesinleşmiş rezervasyonda iptal: CANCELLATION_REQUESTED → iade, isConfirmed false olur', async () => {
    const s = setup({ priceChange: 'none', stepMs: 1000 });
    const b = await s.api.createBooking(s.body);
    const g = b.guestAccessToken;
    const ps = await s.api.createPaymentSession(b.id, { returnUrl: 'firsatmeydani://x' }, g);
    await s.api.completeCheckout(ps.id, 'success');
    // CONFIRMED (henüz tahsil edilmedi) iken talep açılamaz
    s.tick(2000);
    expect((await s.api.getBooking(b.id, g)).status).toBe('CONFIRMED');
    expect(
      await codeOf(s.api.requestCancellation(b.id, { type: 'CANCEL', reason: 'PLAN_CHANGED' }, g)),
    ).toBe('CANCELLATION_NOT_ALLOWED');
    s.tick(3000);
    expect((await s.api.getBooking(b.id, g)).status).toBe('FULFILLED');
    // FG-20: talep öncesi tahmini iade, talepteki tutarla aynı
    const quote = await s.api.getCancellationQuote(b.id, g);
    expect(quote).toMatchObject({ cancellable: true, estimatedRefund: tl(225000) });
    expect((await s.api.listCancellationRequests(b.id, g)).items).toEqual([]);
    const req = await s.api.requestCancellation(
      b.id,
      { type: 'CANCEL', reason: 'PLAN_CHANGED' },
      g,
    );
    expect(req.status).toBe('RECEIVED');
    expect(req.estimatedRefund).toEqual(tl(225000)); // %10 ceza
    const mid = await s.api.getBooking(b.id, g);
    expect(mid.status).toBe('CANCELLATION_REQUESTED');
    expect(mid.isConfirmed).toBe(false);
    expect(await s.api.getCancellationQuote(b.id, g)).toMatchObject({
      cancellable: false,
      estimatedRefund: null,
    });
    expect((await s.api.listCancellationRequests(b.id, g)).items.map((c) => c.id)).toEqual([
      req.id,
    ]);
    expect(
      await codeOf(s.api.requestCancellation(b.id, { type: 'CANCEL', reason: 'OTHER' }, g)),
    ).toBe('CANCELLATION_NOT_ALLOWED');
    s.tick(2000);
    const end = await s.api.getBooking(b.id, g);
    expect(end.status).toBe('REFUNDED');
    expect(end.paymentStatus).toBe('PARTIALLY_REFUNDED');
  });

  it('değişiklik talebi kesinleşmiş rezervasyonda incelemeye düşer, durum değişmez', async () => {
    const s = setup({ priceChange: 'none', stepMs: 1000 });
    const b = await s.api.createBooking(s.body);
    const g = b.guestAccessToken;
    const ps = await s.api.createPaymentSession(b.id, { returnUrl: 'firsatmeydani://x' }, g);
    await s.api.completeCheckout(ps.id, 'success');
    s.tick(10000);
    const req = await s.api.requestCancellation(b.id, { type: 'CHANGE', reason: 'OTHER' }, g);
    expect(req.status).toBe('IN_REVIEW');
    expect((await s.api.getBooking(b.id, g)).status).toBe('FULFILLED');
  });

  it('doğrulama hataları 422 VALIDATION_ERROR ve Türkçe errors[].message', async () => {
    const s = setup();
    try {
      await s.api.createBooking({ ...s.body, contact: { email: 'x', phone: '123' } });
      throw new Error('hata bekleniyordu');
    } catch (e) {
      const err = e as ApiError;
      expect(err.status).toBe(422);
      expect(err.problem?.errors?.map((x) => x.path)).toEqual(['contact.email', 'contact.phone']);
    }
  });

  it('üye: kayıt → rezervasyon → geçmiş ve bildirim; aynı e-posta ikinci kez 409', async () => {
    const s = setup({ priceChange: 'none', stepMs: 1000 });
    const reg = {
      email: 'Ayse@Example.com',
      password: 'cok-gizli-parola',
      fullName: 'Ayşe Yılmaz',
      kvkkConsent: true as const,
    };
    const tokens = await s.api.register(reg);
    expect(await codeOf(s.api.register(reg))).toBe('EMAIL_TAKEN');
    s.setToken(tokens.accessToken);
    expect((await s.api.getMe()).email).toBe('ayse@example.com');
    const b = await s.api.createBooking(s.body);
    expect(b.guestAccessToken).toBeUndefined();
    const ps = await s.api.createPaymentSession(b.id, { returnUrl: 'firsatmeydani://x' });
    await s.api.completeCheckout(ps.id, 'success');
    s.tick(5000);
    const list = await s.api.listMyBookings();
    expect(list.items[0]!.isConfirmed).toBe(true);
    const notes = await s.api.listMyNotifications();
    expect(notes.items[0]!.template).toBe('BOOKING_CONFIRMED');
    expect(notes.items[0]!.mock).toBe(true);
    // parola düz metin saklanmaz
    expect(JSON.stringify(s.stored())).not.toContain('cok-gizli-parola"');
  });

  it('başarılı createBooking sonrası aynı gövde yeni bir işlem sayılır (anahtar serbest bırakılır)', async () => {
    const s = setup({ priceChange: 'none' });
    const a = await s.api.createBooking(s.body);
    const b = await s.api.createBooking(s.body);
    expect(a.id).not.toBe(b.id);
    expect(s.stored()!.bookings).toHaveLength(2);
  });

  it('otel rezervasyonu konuk ister', async () => {
    const s = setup({ priceChange: 'none' });
    const b = await s.api.createBooking({
      offerId: s.r.offerId,
      contact: s.body.contact,
      guests: [{ type: 'ADULT', firstName: 'Ayşe', lastName: 'Yılmaz' }],
    });
    expect(b.productType).toBe('HOTEL');
    expect(
      await codeOf(s.api.createBooking({ offerId: s.r.offerId, contact: s.body.contact })),
    ).toBe('VALIDATION_ERROR');
  });
});
