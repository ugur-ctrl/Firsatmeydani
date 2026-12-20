import { Body, Controller, Get, Headers, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RateLimit } from '../../common/security/rate-limiter';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { Auth } from '../identity/auth.guard';
import { pageQuerySchema } from '../identity/auth.schemas';
import { CurrentPrincipal, Principal } from '../identity/principal';
import {
  acceptPriceSchema,
  cancellationSchema,
  CancellationInput,
  createBookingSchema,
  CreateBookingInput,
  paymentSessionSchema,
} from './booking.schemas';
import { BookingService, Caller } from './booking.service';
import { IdempotencyService } from './idempotency.service';

const caller = (principal: Principal | undefined, guestToken: string | undefined): Caller => ({
  ...(principal ? { principal } : {}),
  ...(guestToken ? { guestToken: guestToken.slice(0, 200) } : {}),
});

@Controller('bookings')
export class BookingController {
  constructor(private readonly bookings: BookingService) {}

  @Post()
  @Auth('optional')
  @RateLimit({ name: 'booking-create', limit: 30, windowSec: 60 })
  async create(
    @CurrentPrincipal() principal: Principal | undefined,
    @Headers('idempotency-key') key: string | undefined,
    @Body(new ZodValidationPipe(createBookingSchema)) body: CreateBookingInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.bookings.create(
      caller(principal, undefined),
      IdempotencyService.requireKey(key),
      body,
    );
    res.status(result.status);
    if (result.replayed) res.setHeader('Idempotent-Replayed', 'true');
    return result.body;
  }

  @Get()
  @Auth('required')
  list(
    @CurrentPrincipal() principal: Principal,
    @Query(new ZodValidationPipe(pageQuerySchema)) q: { cursor?: string; limit: number },
  ) {
    return this.bookings.listMine(principal.userId, q.cursor ?? null, q.limit);
  }

  @Get(':bookingId')
  @Auth('optional')
  get(
    @CurrentPrincipal() principal: Principal | undefined,
    @Headers('x-guest-access-token') guestToken: string | undefined,
    @Param('bookingId') bookingId: string,
  ) {
    return this.bookings.get(caller(principal, guestToken), bookingId);
  }

  @Post(':bookingId/accept-price')
  @Auth('optional')
  async acceptPrice(
    @CurrentPrincipal() principal: Principal | undefined,
    @Headers('x-guest-access-token') guestToken: string | undefined,
    @Headers('idempotency-key') key: string | undefined,
    @Param('bookingId') bookingId: string,
    @Body(new ZodValidationPipe(acceptPriceSchema))
    body: { acceptedTotal: { amountMinor: number; currency: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.bookings.acceptPrice(
      caller(principal, guestToken),
      bookingId,
      IdempotencyService.requireKey(key),
      body.acceptedTotal,
    );
    res.status(result.status);
    return result.body;
  }

  @Post(':bookingId/payment-session')
  @Auth('optional')
  async paymentSession(
    @CurrentPrincipal() principal: Principal | undefined,
    @Headers('x-guest-access-token') guestToken: string | undefined,
    @Headers('idempotency-key') key: string | undefined,
    @Param('bookingId') bookingId: string,
    @Body(new ZodValidationPipe(paymentSessionSchema)) body: { returnUrl: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.bookings.createPaymentSession(
      caller(principal, guestToken),
      bookingId,
      IdempotencyService.requireKey(key),
      body.returnUrl,
    );
    res.status(result.status);
    return result.body;
  }

  /** İptal talebi ÖNCESİ tahmini iade (talep oluşturmaz). */
  @Get(':bookingId/cancellation-quote')
  @Auth('optional')
  cancellationQuote(
    @CurrentPrincipal() principal: Principal | undefined,
    @Headers('x-guest-access-token') guestToken: string | undefined,
    @Param('bookingId') bookingId: string,
  ) {
    return this.bookings.cancellationQuote(caller(principal, guestToken), bookingId);
  }

  @Get(':bookingId/cancellation-requests')
  @Auth('optional')
  listCancellationRequests(
    @CurrentPrincipal() principal: Principal | undefined,
    @Headers('x-guest-access-token') guestToken: string | undefined,
    @Param('bookingId') bookingId: string,
  ) {
    return this.bookings.listCancellations(caller(principal, guestToken), bookingId);
  }

  @Post(':bookingId/cancellation-requests')
  @Auth('optional')
  async cancel(
    @CurrentPrincipal() principal: Principal | undefined,
    @Headers('x-guest-access-token') guestToken: string | undefined,
    @Headers('idempotency-key') key: string | undefined,
    @Param('bookingId') bookingId: string,
    @Body(new ZodValidationPipe(cancellationSchema)) body: CancellationInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.bookings.requestCancellation(
      caller(principal, guestToken),
      bookingId,
      IdempotencyService.requireKey(key),
      body,
    );
    res.status(result.status);
    return result.body;
  }
}
