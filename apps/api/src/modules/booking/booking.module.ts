import { DynamicModule, Module } from '@nestjs/common';
import { Env, ENV } from '../../config/env';
import { NotificationsModule } from '../notifications/notifications.module';
import { SandboxCheckoutController } from '../payment/sandbox-checkout.controller';
import { PAYMENT_GATEWAY, SandboxPaymentGateway } from '../payment/sandbox-gateway';
import { WebhookController } from '../payment/webhook.controller';
import { WebhookService } from '../payment/webhook.service';
import { ProviderAdaptersModule } from '../provider-adapters/provider-adapters.module';
import { SearchModule } from '../search/search.module';
import { BookingController } from './booking.controller';
import { BOOKING_CONFIG, bookingConfigFromEnv } from './booking.config';
import { BookingService } from './booking.service';
import { IdempotencyService } from './idempotency.service';
import { BookingSaga } from './saga/booking-saga';
import { BullOutboxDriver } from './saga/bullmq.driver';
import { ExpirySweeper } from './saga/expiry.sweeper';
import {
  OUTBOX_DRIVER,
  OutboxDriver,
  OutboxProcessor,
  PassiveOutboxDriver,
  SyncOutboxDriver,
} from './saga/outbox.processor';
import { BookingTransitions } from './transitions';

/**
 * BookingOrchestrator + Payment (sandbox) + Refunds + outbox/saga. Sandbox checkout sayfası yalnız
 * PAYMENT_MODE=sandbox iken kaydedilir (env şeması zaten başka değere izin vermez).
 */
/** Süreç rolü: `api` (HTTP) veya `worker` (yalnız BullMQ işçileri, `src/worker.ts`). */
export type ProcessRole = 'api' | 'worker';
/** Süreç rolü sağlayıcısı (AppModule verir). */
export const PROCESS_ROLE = Symbol('PROCESS_ROLE');

export function selectOutboxDriver(
  e: Env,
  role: ProcessRole,
  processor: OutboxProcessor,
  sweeper: ExpirySweeper,
): OutboxDriver {
  if (e.OUTBOX_TRANSPORT === 'sync') {
    if (role === 'worker') throw new Error('İşçi süreci OUTBOX_TRANSPORT=bullmq ister');
    return new SyncOutboxDriver(processor);
  }
  if (role === 'worker' || e.RUN_WORKERS_IN_API) {
    return new BullOutboxDriver(processor, sweeper, {
      redisUrl: e.REDIS_URL,
      pollMs: e.OUTBOX_POLL_MS,
      prefix: e.QUEUE_PREFIX,
    });
  }
  return new PassiveOutboxDriver();
}

@Module({})
export class BookingModule {
  static forRoot(env: Env, role: ProcessRole = 'api'): DynamicModule {
    return {
      module: BookingModule,
      // Backoffice (AdminModule) saga/geçiş servislerini kullanır.
      global: true,
      imports: [SearchModule, ProviderAdaptersModule, NotificationsModule],
      controllers: [
        BookingController,
        WebhookController,
        ...(env.PAYMENT_MODE === 'sandbox' ? [SandboxCheckoutController] : []),
      ],
      providers: [
        BookingService,
        BookingTransitions,
        IdempotencyService,
        BookingSaga,
        OutboxProcessor,
        ExpirySweeper,
        WebhookService,
        { provide: BOOKING_CONFIG, inject: [ENV], useFactory: bookingConfigFromEnv },
        {
          provide: PAYMENT_GATEWAY,
          inject: [ENV],
          useFactory: (e: Env) => new SandboxPaymentGateway(e.SANDBOX_PAYMENT_FLOW),
        },
        {
          provide: OUTBOX_DRIVER,
          inject: [ENV, OutboxProcessor, ExpirySweeper],
          useFactory: (e: Env, processor: OutboxProcessor, sweeper: ExpirySweeper) =>
            selectOutboxDriver(e, role, processor, sweeper),
        },
      ],
      exports: [
        BookingService,
        BookingSaga,
        BookingTransitions,
        OUTBOX_DRIVER,
        PAYMENT_GATEWAY,
        ExpirySweeper,
        OutboxProcessor,
      ],
    };
  }
}
