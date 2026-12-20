import { Body, Controller, Get, Inject, Param, Post, Res } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { Response } from 'express';
import { CLOCK, Clock } from '../../common/clock';
import { newId } from '../../common/ids';
import { ProblemException } from '../../common/problem';
import { ENV, Env } from '../../config/env';
import { allowlistSources, BOOKING_CONFIG, BookingConfig } from '../booking/booking.config';
import { formatTry } from '../notifications/templates';
import { STORE, Store } from '../store/store';
import type { PaymentSessionRow } from '../store/store.types';
import { signWebhook } from './webhook-signature';
import { WebhookService } from './webhook.service';

const OUTCOMES = {
  success: 'Ödeme başarılı',
  declined: 'Reddedildi',
  '3ds_failed': '3DS başarısız',
} as const;
type Outcome = keyof typeof OUTCOMES;

const SESSION_ID = /^ps_[0-9A-Za-z]{10,40}$/;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const notFound = () =>
  new ProblemException(404, 'PAYMENT_SESSION_NOT_FOUND', 'Ödeme oturumu bulunamadı');

/**
 * SANDBOX hosted checkout sayfası (yalnız PAYMENT_MODE=sandbox iken kayıtlıdır). Gerçek ödeme kuruluşunun
 * barındırılan sayfasının yerine geçer: kart alanı YOKTUR, yalnız sonuç düğmeleri vardır. Seçim, sandbox
 * PSP'nin yapacağı gibi imzalı bir webhook üretir ve sunucunun kendi webhook işleyicisine (imza doğrulaması
 * dahil aynı yol) iletilir; ardından kullanıcı izinli `returnUrl`'e yönlendirilir.
 * Sayfada script yoktur; stil nonce'lu, CSP katıdır.
 */
@Controller('sandbox/checkout')
export class SandboxCheckoutController {
  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Env,
    @Inject(BOOKING_CONFIG) private readonly config: BookingConfig,
    private readonly webhooks: WebhookService,
  ) {}

  @Get(':sessionId')
  async page(@Param('sessionId') sessionId: string, @Res() res: Response): Promise<void> {
    const session = await this.load(sessionId);
    const now = this.clock.now();
    let body: string;
    if (session.status === 'OPEN' && session.expiresAt > now) {
      body = `
        <p>Tutar: <strong>${esc(formatTry(session.amountMinor))}</strong></p>
        <p class="muted">İşlem no: ${esc(session.bookingId)} · Akış: ${esc(session.flow)}</p>
        <form method="post" action="/v1/sandbox/checkout/${esc(session.id)}">
          <button name="outcome" value="success" class="ok">${OUTCOMES.success}</button>
          <button name="outcome" value="declined" class="bad">${OUTCOMES.declined}</button>
          <button name="outcome" value="3ds_failed" class="bad">${OUTCOMES['3ds_failed']}</button>
        </form>`;
    } else if (session.status === 'COMPLETED') {
      body = `<p>Bu ödeme oturumu tamamlandı.</p><p><a href="${esc(session.returnUrl)}">Uygulamaya dön</a></p>`;
    } else {
      body = '<p>Bu ödeme oturumunun süresi doldu. Uygulamaya dönüp yeniden deneyin.</p>';
    }
    this.html(res, 200, body);
  }

  @Post(':sessionId')
  async complete(
    @Param('sessionId') sessionId: string,
    @Body() form: { outcome?: string },
    @Res() res: Response,
  ): Promise<void> {
    const session = await this.load(sessionId);
    const outcome = form?.outcome as Outcome;
    if (!(outcome in OUTCOMES)) {
      throw new ProblemException(400, 'BAD_REQUEST', 'Geçersiz seçim');
    }
    const now = this.clock.now();
    if (session.status !== 'OPEN' || session.expiresAt <= now) {
      // Çift tıklama / süresi dolmuş: yeni olay üretilmez.
      this.html(res, 409, '<p>Bu ödeme oturumu artık kullanılamaz.</p>');
      return;
    }
    const event = {
      eventId: newId('evt'),
      type:
        outcome !== 'success'
          ? 'payment.failed'
          : session.flow === 'AUTHORIZE_THEN_CAPTURE'
            ? 'payment.authorized'
            : 'payment.captured',
      sessionId: session.id,
      bookingId: session.bookingId,
      pspReference: `SBX-${session.id.slice(3, 19)}`,
      amount: { amountMinor: session.amountMinor, currency: session.currency },
      ...(outcome === 'declined' ? { failureCode: 'CARD_DECLINED' } : {}),
      ...(outcome === '3ds_failed' ? { failureCode: 'THREE_DS_FAILED' } : {}),
      occurredAt: now.toISOString(),
    };
    const raw = JSON.stringify(event);
    const signature = signWebhook(
      this.env.SANDBOX_WEBHOOK_SECRET,
      raw,
      Math.floor(now.getTime() / 1000),
    );
    await this.webhooks.handle(raw, signature);
    const target = new URL(session.returnUrl);
    target.searchParams.set('bookingId', session.bookingId);
    target.searchParams.set('sessionId', session.id);
    target.searchParams.set('result', outcome);
    this.csp(res, randomBytes(16).toString('base64'));
    res.redirect(303, target.toString());
  }

  private async load(sessionId: string): Promise<PaymentSessionRow> {
    if (!SESSION_ID.test(sessionId)) throw notFound();
    const s = await this.store.tx((r) => r.findPaymentSession(sessionId));
    if (!s) throw notFound();
    return s;
  }

  private csp(res: Response, nonce: string): void {
    const formTargets = ["'self'", ...allowlistSources(this.config.returnUrlAllowlist)].join(' ');
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; style-src 'nonce-${nonce}'; form-action ${formTargets}; ` +
        "frame-ancestors 'none'; base-uri 'none'",
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
  }

  private html(res: Response, status: number, body: string): void {
    const nonce = randomBytes(16).toString('base64');
    this.csp(res, nonce);
    res.status(status).type('text/html; charset=utf-8').send(`<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Deneme (sandbox) ödeme sayfası — Fırsatmeydanı</title>
<style nonce="${nonce}">
body{font-family:system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem;color:#1f2933}
.banner{background:#fff4e5;border:1px solid #f0b429;padding:.75rem;border-radius:.5rem}
.muted{color:#52606d;font-size:.9rem}form{display:flex;flex-direction:column;gap:.5rem;margin-top:1rem}
button{padding:.75rem;border-radius:.5rem;border:0;font-size:1rem;cursor:pointer}
.ok{background:#2f855a;color:#fff}.bad{background:#e2e8f0;color:#1f2933}
</style></head><body>
<h1>Deneme (sandbox) ödeme sayfası</h1>
<p class="banner">Test sürümü: gerçek ödeme alınmaz ve kart bilgisi istenmez. Deneme sonucunu aşağıdan seçin.</p>
${body}
</body></html>`);
  }
}
