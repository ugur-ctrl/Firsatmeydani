import { Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { formatTrDateTime } from '../../common/time';
import { newId, opaqueToken } from '../../common/ids';
import { ProblemException } from '../../common/problem';
import { safeEqual, sha256Hex } from '../../common/security/digest';
import { PII_CIPHER, PiiCipher } from '../../common/security/pii-cipher';
import { writeAudit } from '../audit/audit';
import type { Principal } from '../identity/principal';
import { unauthorized } from '../identity/auth.guard';
import type { CanonicalOffer } from '../normalization/canonical.types';
import { hotelById } from '../provider-adapters/mock/reference-data';
import { PROVIDER_REGISTRY, ProviderRegistry } from '../provider-adapters/provider-registry';
import { OffersService } from '../search/offers.service';
import { PAYMENT_GATEWAY, PaymentGateway } from '../payment/sandbox-gateway';
import { STORE, Store, txWithRetry } from '../store/store';
import type { BookingRow, CancellationRequestRow, PaymentRow } from '../store/store.types';
import { BOOKING_CONFIG, BookingConfig, isAllowedReturnUrl } from './booking.config';
import {
  bookingExpired,
  bookingNotFound,
  invalidState,
  priceChangedAgain,
  providerUnavailable,
  soldOut,
} from './booking.errors';
import type { BookingPii } from './booking.pii';
import { BookingView, presentBooking } from './booking.presenter';
import type { CancellationInput, CreateBookingInput } from './booking.schemas';
import { IdempotencyService, IdempotentResult } from './idempotency.service';
import { bookingSummary, validateAgainstOffer } from './offer-validation';
import { Actor, CONFIRMED_STATES } from './state-machine';
import { BookingTransitions, SYSTEM } from './transitions';

export interface Caller {
  principal?: Principal;
  guestToken?: string;
}

type PriceCheck =
  { kind: 'same' | 'changed'; totalMinor: number; providerOfferRef: string } | { kind: 'sold_out' };

const PAYABLE = new Set(['AWAITING_PAYMENT', 'PAYMENT_FAILED']);
const PAID_OR_LATER = new Set([
  'PAYMENT_AUTHORIZED',
  'BOOKING_PENDING',
  'CONFIRMED',
  'CAPTURED',
  'FULFILLED',
]);

@Injectable()
export class BookingService {
  private readonly log = new Logger('BookingService');

  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(PII_CIPHER) private readonly pii: PiiCipher,
    @Inject(BOOKING_CONFIG) private readonly config: BookingConfig,
    @Inject(PROVIDER_REGISTRY) private readonly registry: ProviderRegistry,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
    private readonly offers: OffersService,
    private readonly transitions: BookingTransitions,
    private readonly idempotency: IdempotencyService,
  ) {}

  // ---------------------------------------------------------------- createBooking

  create(
    caller: Caller,
    key: string,
    input: CreateBookingInput,
  ): Promise<IdempotentResult<BookingView>> {
    const who = caller.principal?.userId ?? null;
    const scope = who ? `user:${who}:createBooking` : 'guest:createBooking';
    const hash = IdempotencyService.hash({ op: 'createBooking', who, body: input });
    return this.idempotency.run(scope, key, hash, { status: 201, replayStatus: 200 }, () =>
      this.doCreate(caller, input),
    );
  }

  private async doCreate(caller: Caller, input: CreateBookingInput): Promise<BookingView> {
    const offer = await this.offers.load(input.offerId);
    validateAgainstOffer(input, offer);
    const adapter = this.registry.get(offer.providerId);
    if (!adapter) throw new ProblemException(404, 'OFFER_NOT_FOUND', 'Teklif bulunamadı');

    const now = this.clock.now();
    const id = newId('bk');
    const actor = this.actorOf(caller);
    const guestAccessToken = caller.principal ? undefined : opaqueToken('gat');
    const pii: BookingPii = {
      contact: input.contact,
      ...(input.travellers ? { travellers: input.travellers } : {}),
      ...(input.guests ? { guests: input.guests } : {}),
    };
    const hotelName = offer.productType === 'HOTEL' ? hotelById(offer.hotelId)?.name : undefined;
    let booking: BookingRow = {
      id,
      userId: caller.principal?.userId ?? null,
      guestTokenHash: guestAccessToken ? sha256Hex(guestAccessToken) : null,
      productType: offer.productType,
      offerId: offer.id,
      providerId: offer.providerId,
      providerName: offer.providerName,
      providerIsMock: offer.isMock,
      providerOfferRef: offer.providerOfferRef,
      status: 'DRAFT',
      paymentStatus: 'NONE',
      paymentFlow: this.gateway.flow,
      totalMinor: offer.display.totalMinor,
      currency: 'TRY',
      previousTotalMinor: null,
      priceChangedAt: null,
      priceVerifiedAt: null,
      priceAcceptedAt: null,
      holdId: null,
      holdExpiresAt: null,
      providerBookingRef: null,
      providerReference: null,
      providerTotalMinor: null,
      providerCurrency: null,
      bookAttemptedAt: null,
      pollCount: 0,
      summary: bookingSummary(offer, hotelName),
      piiCipher: this.pii.encryptJson(pii, `booking:${id}`),
      piiKeyVersion: this.pii.currentVersion,
      contactEmailHash: this.pii.blindIndex(input.contact.email),
      contactEmailHashVersion: this.pii.currentVersion,
      expiresAt: null,
      version: 0,
      createdAt: now,
      updatedAt: now,
    };
    booking = await this.store.tx(async (r) => {
      await r.insertBooking(booking);
      await this.transitions.created(r, booking, actor);
      return this.transitions.transition(r, booking, 'REPRICING', {
        actor: SYSTEM,
        reason: 'CREATE',
      });
    });

    const check = await this.checkPrice(booking, offer);
    booking = await this.applyPriceCheck(booking, check, 'CREATE');
    const view = await this.view(booking.id, { guestAccessToken });
    return view;
  }

  // ---------------------------------------------------------------- accept-price

  acceptPrice(
    caller: Caller,
    bookingId: string,
    key: string,
    accepted: { amountMinor: number; currency: string },
  ): Promise<IdempotentResult<BookingView>> {
    const hash = IdempotencyService.hash({ op: 'acceptPrice', bookingId, accepted });
    return this.authorize(caller, bookingId).then(() =>
      this.idempotency.run(`booking:${bookingId}:acceptPrice`, key, hash, { status: 200 }, () =>
        this.doAcceptPrice(caller, bookingId, accepted),
      ),
    );
  }

  private async doAcceptPrice(
    caller: Caller,
    bookingId: string,
    accepted: { amountMinor: number; currency: string },
  ): Promise<BookingView> {
    let booking = await this.authorize(caller, bookingId);
    if (booking.status !== 'PRICE_CHANGED') throw invalidState(booking.status);
    if (accepted.amountMinor !== booking.totalMinor || accepted.currency !== booking.currency) {
      throw priceChangedAgain(booking.totalMinor, booking.currency);
    }
    const now = this.clock.now();
    const fresh =
      booking.priceVerifiedAt &&
      now.getTime() - booking.priceVerifiedAt.getTime() <= this.config.priceMaxAgeMs;
    if (!fresh) {
      // Teyit eskimiş: yeniden sorgula; tutar yine değiştiyse kullanıcı yeni tutarı görmeli.
      booking = await this.store.tx(async (r) =>
        this.transitions.transition(r, (await r.findBooking(bookingId))!, 'REPRICING', {
          actor: SYSTEM,
          reason: 'ACCEPT_STALE_PRICE',
        }),
      );
      const offer = await this.offers.load(booking.offerId);
      booking = await this.applyPriceCheck(
        booking,
        await this.checkPrice(booking, offer),
        'ACCEPT',
      );
      if (booking.status === 'PRICE_CHANGED')
        throw priceChangedAgain(booking.totalMinor, booking.currency);
      return this.view(booking.id);
    }
    const hold = await this.tryHold(booking);
    const actor = this.actorOf(caller);
    await this.store.tx(async (r) => {
      const current = (await r.findBooking(bookingId))!;
      await this.transitions.transition(r, current, 'AWAITING_PAYMENT', {
        actor,
        reason: 'PRICE_ACCEPTED',
        note: 'Yeni fiyatı onayladınız; ödeme bekleniyor.',
        patch: {
          priceAcceptedAt: now,
          expiresAt: this.expiry(now, hold?.expiresAt),
          ...(hold ? { holdId: hold.holdId, holdExpiresAt: hold.expiresAt } : {}),
        },
        data: { acceptedTotalMinor: accepted.amountMinor },
      });
    });
    return this.view(bookingId);
  }

  // ---------------------------------------------------------------- payment-session

  createPaymentSession(
    caller: Caller,
    bookingId: string,
    key: string,
    returnUrl: string,
  ): Promise<IdempotentResult<ReturnType<typeof presentSession>>> {
    const hash = IdempotencyService.hash({ op: 'paymentSession', bookingId, returnUrl });
    return this.authorize(caller, bookingId).then(() => {
      if (!isAllowedReturnUrl(returnUrl, this.config.returnUrlAllowlist)) {
        throw new ProblemException(
          422,
          'VALIDATION_ERROR',
          'İstek doğrulanamadı',
          'Dönüş adresi izinli değil.',
          {
            errors: [
              { path: 'returnUrl', message: 'Dönüş adresi izinli adresler listesinde değil.' },
            ],
          },
        );
      }
      return this.idempotency.run(
        `booking:${bookingId}:paymentSession`,
        key,
        hash,
        { status: 201 },
        () => this.doCreateSession(caller, bookingId, returnUrl),
      );
    });
  }

  private async doCreateSession(caller: Caller, bookingId: string, returnUrl: string) {
    let booking = await this.authorize(caller, bookingId);
    const now = this.clock.now();
    if (booking.status === 'EXPIRED') throw bookingExpired();
    if (booking.status === 'PRICE_CHANGED') {
      throw new ProblemException(
        409,
        'PRICE_CHANGE_NOT_ACCEPTED',
        'Değişen fiyat henüz onaylanmadı',
        'Ödemeden önce yeni tutarı onaylamanız gerekiyor.',
        { bookingStatus: booking.status },
      );
    }
    if (PAID_OR_LATER.has(booking.status)) {
      throw new ProblemException(
        409,
        'BOOKING_ALREADY_PAID',
        'Bu rezervasyonun ödemesi alındı',
        undefined,
        {
          bookingStatus: booking.status,
        },
      );
    }
    if (!PAYABLE.has(booking.status)) throw invalidState(booking.status);
    if (booking.expiresAt && booking.expiresAt <= now) {
      await this.expire(bookingId);
      throw bookingExpired();
    }
    if (
      !booking.priceVerifiedAt ||
      now.getTime() - booking.priceVerifiedAt.getTime() > this.config.priceMaxAgeMs
    ) {
      await this.revalidate(booking);
      const after = await this.store.tx((r) => r.findBooking(bookingId));
      throw new ProblemException(
        409,
        'PRICE_REVALIDATION_REQUIRED',
        'Fiyat yeniden doğrulandı',
        'Fiyat 15 dakikadan uzun süre önce doğrulanmıştı ve sağlayıcıda yeniden doğrulandı. Güncel tutarı ' +
          'kontrol edip devam edin.',
        { bookingStatus: after?.status },
      );
    }
    const sessionId = newId('ps');
    const expiresAt = new Date(
      Math.min(now.getTime() + this.config.sessionTtlMs, booking.expiresAt?.getTime() ?? Infinity),
    );
    const actor = this.actorOf(caller);
    booking = await this.store.tx(async (r) => {
      let b = (await r.findBooking(bookingId))!;
      if (b.status === 'PAYMENT_FAILED') {
        b = await this.transitions.transition(r, b, 'AWAITING_PAYMENT', {
          actor,
          reason: 'PAYMENT_RETRY',
        });
      } else if (b.status !== 'AWAITING_PAYMENT') {
        throw invalidState(b.status);
      }
      await r.insertPaymentSession({
        id: sessionId,
        bookingId,
        amountMinor: b.totalMinor,
        currency: b.currency,
        flow: b.paymentFlow,
        status: 'OPEN',
        returnUrl,
        expiresAt,
        createdAt: now,
        completedAt: null,
      });
      const payment: PaymentRow = {
        id: newId('pay'),
        bookingId,
        sessionId,
        status: 'PENDING',
        amountMinor: b.totalMinor,
        capturedMinor: 0,
        refundedMinor: 0,
        currency: b.currency,
        pspReference: null,
        failureCode: null,
        primary: false,
        createdAt: now,
        updatedAt: now,
      };
      await r.insertPayment(payment);
      await writeAudit(
        r,
        now,
        actor,
        'PAYMENT_SESSION_CREATED',
        { type: 'booking', id: bookingId },
        {
          sessionId,
          amountMinor: b.totalMinor,
          flow: b.paymentFlow,
        },
      );
      return b;
    });
    return presentSession(
      {
        id: sessionId,
        bookingId,
        amountMinor: booking.totalMinor,
        currency: booking.currency,
        expiresAt,
      },
      this.config.publicBaseUrl,
    );
  }

  // ---------------------------------------------------------------- cancellation

  requestCancellation(
    caller: Caller,
    bookingId: string,
    key: string,
    input: CancellationInput,
  ): Promise<IdempotentResult<ReturnType<typeof presentCancellation>>> {
    const hash = IdempotencyService.hash({ op: 'cancellation', bookingId, input });
    return this.authorize(caller, bookingId).then(() =>
      this.idempotency.run(`booking:${bookingId}:cancellation`, key, hash, { status: 202 }, () =>
        this.doCancel(caller, bookingId, input),
      ),
    );
  }

  private async doCancel(caller: Caller, bookingId: string, input: CancellationInput) {
    const booking = await this.authorize(caller, bookingId);
    const actor = this.actorOf(caller);
    const now = this.clock.now();
    const offer = await this.offers.load(booking.offerId).catch(() => null);
    const estimate = estimateRefund(booking, offer, now);
    const id = newId('cr');
    const base: CancellationRequestRow = {
      id,
      bookingId,
      type: input.type,
      reason: input.reason,
      noteCipher: input.note ? this.pii.encrypt(input.note, `cancellation:${id}`) : null,
      status: 'RECEIVED',
      estimatedRefundMinor: null,
      currency: booking.currency,
      policySummary: estimate.policy,
      previousStatus: booking.status,
      decidedBy: null,
      decidedAt: null,
      decisionNote: null,
      createdAt: now,
      updatedAt: now,
    };
    const row = await txWithRetry(this.store, async (r) => {
      const b = (await r.findBooking(bookingId))!;
      const open = (await r.listCancellations(bookingId)).some((c) =>
        ['RECEIVED', 'IN_REVIEW', 'APPROVED'].includes(c.status),
      );
      if (input.type === 'CHANGE') {
        if (!CONFIRMED_STATES.has(b.status) || open) throw cancellationNotAllowed(b.status);
        const c: CancellationRequestRow = {
          ...base,
          status: 'IN_REVIEW',
          policySummary:
            'Değişiklik talepleri operasyon ekibince sağlayıcı kurallarına göre incelenir; ücret farkı olabilir.',
        };
        await r.insertCancellation(c);
        await this.transitions.outbox(r, 'notification.email', bookingId, {
          template: 'CANCELLATION_RECEIVED',
        });
        await writeAudit(
          r,
          now,
          actor,
          'CHANGE_REQUESTED',
          { type: 'booking', id: bookingId },
          { cancellationId: id },
        );
        return c;
      }
      if (PAYABLE.has(b.status) || b.status === 'PRICE_CHANGED') {
        // Ödeme öncesi iptal: sağlayıcıda kesin kayıt yok, tahsilat yok.
        const c: CancellationRequestRow = {
          ...base,
          status: 'COMPLETED',
          estimatedRefundMinor: 0,
          policySummary: 'Ödeme alınmadan iptal edildi; ücret yoktur.',
        };
        await r.insertCancellation(c);
        await this.transitions.transition(r, b, 'CANCELLED', {
          actor,
          reason: 'CANCELLED_BEFORE_PAYMENT',
        });
        return c;
      }
      if (!['CAPTURED', 'FULFILLED'].includes(b.status) || open)
        throw cancellationNotAllowed(b.status);
      const c: CancellationRequestRow = { ...base, estimatedRefundMinor: estimate.amountMinor };
      await r.insertCancellation(c);
      await this.transitions.transition(r, b, 'CANCELLATION_REQUESTED', {
        actor,
        reason: input.reason,
        data: { cancellationId: id },
      });
      await this.transitions.outbox(
        r,
        'booking.provider_cancel',
        bookingId,
        { cancellationId: id },
        { maxAttempts: 1 },
      );
      await this.transitions.outbox(r, 'notification.email', bookingId, {
        template: 'CANCELLATION_RECEIVED',
      });
      return c;
    });
    return presentCancellation(row);
  }

  /**
   * İptal talebi öncesi tahmin: talep oluşturmaz, durum değiştirmez. Tutar tahminidir; kesin tutar
   * sağlayıcının iptal yanıtına göre belirlenir.
   */
  async cancellationQuote(caller: Caller, bookingId: string) {
    const b = await this.authorize(caller, bookingId);
    const now = this.clock.now();
    const open = (await this.store.tx((r) => r.listCancellations(bookingId))).some((c) =>
      ['RECEIVED', 'IN_REVIEW', 'APPROVED'].includes(c.status),
    );
    const base = {
      bookingId,
      quotedAt: now.toISOString(),
      total: { amountMinor: b.totalMinor, currency: b.currency },
    };
    if (PAYABLE.has(b.status) || b.status === 'PRICE_CHANGED') {
      return {
        ...base,
        cancellable: true,
        estimatedRefund: { amountMinor: 0, currency: b.currency },
        policySummary: 'Ödeme yapılmadığı için iptal ücretsizdir; iade edilecek tutar yoktur.',
      };
    }
    if (['CAPTURED', 'FULFILLED'].includes(b.status) && !open) {
      const offer = await this.offers.load(b.offerId).catch(() => null);
      const estimate = estimateRefund(b, offer, now);
      return {
        ...base,
        cancellable: true,
        estimatedRefund: { amountMinor: estimate.amountMinor, currency: b.currency },
        policySummary: estimate.policy,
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
  }

  async listCancellations(caller: Caller, bookingId: string) {
    await this.authorize(caller, bookingId);
    const rows = await this.store.tx((r) => r.listCancellations(bookingId));
    return { items: [...rows].reverse().map(presentCancellation) };
  }

  // ---------------------------------------------------------------- okuma

  async get(caller: Caller, bookingId: string): Promise<BookingView> {
    await this.authorize(caller, bookingId);
    return this.view(bookingId);
  }

  async listMine(userId: string, cursor: string | null, limit: number) {
    return this.store.tx(async (r) => {
      const page = await r.listBookingsByUser(userId, cursor, limit);
      const items = [];
      for (const b of page.items) items.push(presentBooking(b, await r.listTransitions(b.id)));
      return { items, nextCursor: page.nextCursor };
    });
  }

  async view(bookingId: string, extra: { guestAccessToken?: string } = {}): Promise<BookingView> {
    return this.store.tx(async (r) => {
      const b = await r.findBooking(bookingId);
      if (!b) throw bookingNotFound();
      return presentBooking(b, await r.listTransitions(bookingId), extra);
    });
  }

  /**
   * Erişim denetimi (IDOR koruması): oturumdaki kullanıcı yalnız kendi rezervasyonunu, misafir yalnız
   * jetonunun ait olduğu rezervasyonu görür. Yetkisiz erişim 404 döner (varlık sızdırılmaz).
   */
  async authorize(caller: Caller, bookingId: string): Promise<BookingRow> {
    if (!caller.principal && !caller.guestToken) throw unauthorized();
    const b = /^bk_[0-9A-Za-z]{10,40}$/.test(bookingId)
      ? await this.store.tx((r) => r.findBooking(bookingId))
      : null;
    if (!b) throw bookingNotFound();
    const ownerOk = !!caller.principal && b.userId === caller.principal.userId;
    const guestOk =
      !!caller.guestToken &&
      !!b.guestTokenHash &&
      safeEqual(sha256Hex(caller.guestToken), b.guestTokenHash);
    if (!ownerOk && !guestOk) throw bookingNotFound();
    return b;
  }

  // ---------------------------------------------------------------- yardımcılar

  /** Ödeme süresi dolmuş rezervasyonu EXPIRED yapar (süpürücü ve istek yolunda ortak). */
  async expire(bookingId: string): Promise<boolean> {
    return txWithRetry(this.store, async (r) => {
      const b = await r.findBooking(bookingId);
      if (!b || !['AWAITING_PAYMENT', 'PRICE_CHANGED', 'PAYMENT_FAILED'].includes(b.status))
        return false;
      if (!b.expiresAt || b.expiresAt > this.clock.now()) return false;
      await this.transitions.transition(r, b, 'EXPIRED', {
        actor: SYSTEM,
        reason: 'PAYMENT_WINDOW_ELAPSED',
      });
      for (const s of await r.listPaymentSessions(bookingId)) {
        if (s.status === 'OPEN') await r.updatePaymentSession(s.id, { status: 'EXPIRED' });
      }
      await this.transitions.outbox(r, 'notification.email', bookingId, {
        template: 'BOOKING_EXPIRED',
      });
      return true;
    });
  }

  private async revalidate(booking: BookingRow): Promise<void> {
    const b = await this.store.tx(async (r) =>
      this.transitions.transition(r, (await r.findBooking(booking.id))!, 'REPRICING', {
        actor: SYSTEM,
        reason: 'PRICE_STALE_AT_PAYMENT',
      }),
    );
    const offer = await this.offers.load(b.offerId);
    await this.applyPriceCheck(b, await this.checkPrice(b, offer), 'REVALIDATE');
  }

  /** Canlı fiyat teyidi (OffersService.reprice). Sağlayıcı hatası olursa rezervasyon FAILED olur. */
  private async checkPrice(booking: BookingRow, offer: CanonicalOffer): Promise<PriceCheck> {
    try {
      const res = await this.offers.reprice(offer.id);
      if (res.status === 'SOLD_OUT' || !res.currentPrice) return { kind: 'sold_out' };
      const fresh = await this.offers.load(offer.id);
      const totalMinor = res.currentPrice.amountMinor;
      return {
        kind: totalMinor === booking.totalMinor ? 'same' : 'changed',
        totalMinor,
        providerOfferRef: fresh.providerOfferRef,
      };
    } catch (err) {
      const problem = mapRepriceError(err);
      await txWithRetry(this.store, async (r) =>
        this.transitions.transition(r, (await r.findBooking(booking.id))!, 'FAILED', {
          actor: SYSTEM,
          reason: problem.code,
          note: 'Fiyat sağlayıcıda doğrulanamadı.',
        }),
      );
      throw problem;
    }
  }

  private async applyPriceCheck(
    booking: BookingRow,
    check: PriceCheck,
    reason: string,
  ): Promise<BookingRow> {
    const now = this.clock.now();
    if (check.kind === 'sold_out') {
      await txWithRetry(this.store, async (r) =>
        this.transitions.transition(r, (await r.findBooking(booking.id))!, 'FAILED', {
          actor: SYSTEM,
          reason: 'SOLD_OUT',
          note: 'Teklif sağlayıcıda tükendi.',
        }),
      );
      throw soldOut();
    }
    const hold =
      check.kind === 'same'
        ? await this.tryHold({ ...booking, providerOfferRef: check.providerOfferRef })
        : null;
    return txWithRetry(this.store, async (r) => {
      const b = (await r.findBooking(booking.id))!;
      if (check.kind === 'same') {
        return this.transitions.transition(r, b, 'AWAITING_PAYMENT', {
          actor: SYSTEM,
          reason: `${reason}_PRICE_CONFIRMED`,
          patch: {
            priceVerifiedAt: now,
            providerOfferRef: check.providerOfferRef,
            expiresAt: this.expiry(now, hold?.expiresAt),
            ...(hold ? { holdId: hold.holdId, holdExpiresAt: hold.expiresAt } : {}),
          },
        });
      }
      return this.transitions.transition(r, b, 'PRICE_CHANGED', {
        actor: SYSTEM,
        reason: `${reason}_PRICE_CHANGED`,
        patch: {
          previousTotalMinor: b.totalMinor,
          totalMinor: check.totalMinor,
          priceChangedAt: now,
          priceVerifiedAt: now,
          providerOfferRef: check.providerOfferRef,
          expiresAt: this.expiry(now),
          holdId: null,
          holdExpiresAt: null,
        },
        data: { previousTotalMinor: b.totalMinor, newTotalMinor: check.totalMinor },
      });
    });
  }

  /**
   * Sağlayıcı yer tutmayı destekliyorsa ödeme süresince yer tutulur (en iyi çaba). Hold asla otomatik
   * tekrarlanmaz; başarısızsa rezervasyon hold'suz devam eder (book anında stok yeniden denetlenir).
   */
  private async tryHold(booking: BookingRow): Promise<{ holdId: string; expiresAt: Date } | null> {
    const adapter = this.registry.get(booking.providerId);
    if (!adapter || !adapter.capabilities.has('hold')) return null;
    try {
      const res = await adapter.hold(booking.providerOfferRef);
      return res.kind === 'ok' ? res.value : null;
    } catch (err) {
      this.log.warn(`hold başarısız (${booking.id}): ${(err as Error).message}`);
      return null;
    }
  }

  private expiry(now: Date, holdExpiresAt?: Date): Date {
    const window = now.getTime() + this.config.paymentWindowMs;
    return new Date(holdExpiresAt ? Math.min(window, holdExpiresAt.getTime()) : window);
  }

  private actorOf(caller: Caller): Actor {
    return caller.principal
      ? { type: 'USER', id: caller.principal.userId }
      : { type: 'GUEST', id: null };
  }
}

function cancellationNotAllowed(status: string): ProblemException {
  return new ProblemException(
    409,
    'CANCELLATION_NOT_ALLOWED',
    'Bu rezervasyon için iptal/değişiklik talebi açılamaz',
    `Rezervasyonun güncel durumu: ${status}. Açık bir talep varsa sonuçlanmasını bekleyin.`,
    { bookingStatus: status },
  );
}

function mapRepriceError(err: unknown): ProblemException {
  if (err instanceof ProblemException) {
    if (err.status === 404 || err.status === 410) {
      return new ProblemException(
        409,
        'OFFER_NO_LONGER_AVAILABLE',
        'Teklif artık sağlayıcıda bulunmuyor',
        'Lütfen yeniden arama yapın.',
      );
    }
    if (err.status === 409) return err;
  }
  return providerUnavailable();
}

/** Mock iade kuralları (tahmini). Kesin tutar sağlayıcının iptal yanıtına göre hesaplanır. */
export function estimateRefund(
  booking: BookingRow,
  offer: CanonicalOffer | null,
  now: Date,
): { amountMinor: number; policy: string } {
  const total = booking.totalMinor;
  if (!offer)
    return { amountMinor: 0, policy: 'İade koşulu sağlayıcı yanıtına göre belirlenecek.' };
  const d = offer.display;
  const share = (part: number) =>
    d.totalMinor > 0 ? Math.floor((total * part) / d.totalMinor) : 0;
  if (offer.productType === 'FLIGHT') {
    const penalty = offer.refundRules.refundPenaltyPercent;
    if (offer.refundability === 'NON_REFUNDABLE') {
      return {
        amountMinor: share(d.taxesMinor),
        policy: 'İade edilemez tarife: yalnız vergiler iade edilir.',
      };
    }
    const cut = share(Math.round((d.baseMinor * (penalty ?? 100)) / 100));
    return {
      amountMinor: Math.max(0, total - cut),
      policy: `İade edilebilir tarife: taban ücretin %${penalty ?? 100} kadarı kesinti olarak düşülür.`,
    };
  }
  const free = offer.cancellation.freeCancellationUntil;
  if (free && free > now) {
    return {
      amountMinor: total,
      policy: `${formatTrDateTime(free)} tarihine kadar ücretsiz iptal; tam iade (tahmini).`,
    };
  }
  const pct = offer.cancellation.penaltyPercent;
  return {
    amountMinor: Math.max(0, total - Math.round((total * pct) / 100)),
    policy: `Ücretsiz iptal süresi geçti: tutarın %${pct} kadarı kesilir.`,
  };
}

export function presentSession(
  s: { id: string; bookingId: string; amountMinor: number; currency: string; expiresAt: Date },
  baseUrl: string,
) {
  return {
    id: s.id,
    bookingId: s.bookingId,
    checkoutUrl: `${baseUrl}/v1/sandbox/checkout/${s.id}`,
    amount: { amountMinor: s.amountMinor, currency: s.currency },
    mode: 'sandbox' as const,
    expiresAt: s.expiresAt.toISOString(),
  };
}

export function presentCancellation(c: CancellationRequestRow) {
  return {
    id: c.id,
    bookingId: c.bookingId,
    type: c.type,
    status: c.status,
    estimatedRefund:
      c.estimatedRefundMinor === null
        ? null
        : { amountMinor: c.estimatedRefundMinor, currency: c.currency },
    policySummary: c.policySummary,
    createdAt: c.createdAt.toISOString(),
  };
}
