import { Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { RateLimit } from '../../common/security/rate-limiter';
import { WebhookService } from './webhook.service';

/** Sandbox ödeme kuruluşu webhook'u. Kimlik doğrulaması HMAC imzasıyla yapılır (oturum yok). */
@Controller('webhooks/payments')
export class WebhookController {
  constructor(private readonly webhooks: WebhookService) {}

  @Post('sandbox')
  @HttpCode(204)
  @RateLimit({ name: 'webhook-sandbox', limit: 300, windowSec: 60 })
  async sandbox(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-signature') signature: string | undefined,
  ): Promise<void> {
    await this.webhooks.handle(req.rawBody, signature);
  }
}
