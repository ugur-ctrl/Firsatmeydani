import { Module } from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { ENV, Env } from '../../config/env';
import { createMockAdapters, createRegistry, PROVIDER_REGISTRY } from './provider-registry';
import { ProvidersController } from './providers.controller';

@Module({
  controllers: [ProvidersController],
  providers: [
    {
      provide: PROVIDER_REGISTRY,
      inject: [ENV, CLOCK],
      // PROVIDER_MODE env şemasında yalnız 'mock' olabilir; gerçek adapter yoktur.
      useFactory: (env: Env, clock: Clock) =>
        createRegistry(createMockAdapters(clock, env.MOCK_PROVIDER_PROFILE), {
          timeoutMs: env.PROVIDER_TIMEOUT_MS,
        }),
    },
  ],
  exports: [PROVIDER_REGISTRY],
})
export class ProviderAdaptersModule {}
