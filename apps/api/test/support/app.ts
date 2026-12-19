import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/bootstrap';
import { CLOCK, FixedClock } from '../../src/common/clock';
import { loadEnv } from '../../src/config/env';
import { PG_POOL, REDIS } from '../../src/health/health.service';
import { CATALOG_STORE } from '../../src/modules/catalog/catalog.store';
import { InMemoryCatalogStore } from '../../src/modules/catalog/in-memory-catalog.store';
import { PrismaService } from '../../src/modules/catalog/prisma.service';
import type { ProviderAdapter } from '../../src/modules/provider-adapters/adapter.types';
import {
  createRegistry,
  PROVIDER_REGISTRY,
} from '../../src/modules/provider-adapters/provider-registry';
import type { ResiliencePolicy } from '../../src/modules/provider-adapters/resilience/resilient-adapter';
import { InMemoryRateLimiter, RATE_LIMITER } from '../../src/common/security/rate-limiter';
import { RATE_LIMIT_REDIS } from '../../src/common/security/security.module';
import { InMemoryStore } from '../../src/modules/store/in-memory.store';
import { STORE } from '../../src/modules/store/store';

export const TEST_ENV_SOURCE = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  MOCK_PROVIDER_PROFILE: 'fast',
  NODE_ENV: 'test',
  WORKERS_ENABLED: 'false',
  PUBLIC_BASE_URL: 'http://localhost:3000',
};

export const testEnv = loadEnv(TEST_ENV_SOURCE);

/** Docker gerektirmeyen uygulama: bellek içi katalog, sabit saat, verilen mock adapter'lar. */
export async function buildApp(opts: {
  clock: FixedClock;
  adapters?: ProviderAdapter[];
  policy?: Partial<ResiliencePolicy>;
  store?: InMemoryCatalogStore;
  dbUp?: boolean;
  /** Ortam değişkeni geçersiz kılmaları (ör. SANDBOX_PAYMENT_FLOW). */
  env?: Record<string, string>;
  dataStore?: InMemoryStore;
}): Promise<{ app: INestApplication; store: InMemoryCatalogStore; dataStore: InMemoryStore }> {
  const store = opts.store ?? new InMemoryCatalogStore();
  const dataStore = opts.dataStore ?? new InMemoryStore();
  const env = opts.env ? loadEnv({ ...TEST_ENV_SOURCE, ...opts.env }) : testEnv;
  let builder = Test.createTestingModule({ imports: [AppModule.forRoot(env)] })
    .overrideProvider(PG_POOL)
    .useValue({
      query:
        opts.dbUp === false
          ? jest.fn().mockRejectedValue(new Error('down'))
          : jest.fn().mockResolvedValue({}),
      end: jest.fn(),
    })
    .overrideProvider(REDIS)
    .useValue({ ping: jest.fn().mockResolvedValue('PONG'), quit: jest.fn() })
    .overrideProvider(PrismaService)
    .useValue({ $disconnect: jest.fn() })
    .overrideProvider(CATALOG_STORE)
    .useValue(store)
    .overrideProvider(CLOCK)
    .useValue(opts.clock)
    .overrideProvider(STORE)
    .useValue(dataStore)
    .overrideProvider(RATE_LIMIT_REDIS)
    .useValue({ quit: jest.fn().mockResolvedValue('OK') })
    .overrideProvider(RATE_LIMITER)
    .useValue(new InMemoryRateLimiter(() => opts.clock.now().getTime()));
  if (opts.adapters) {
    builder = builder
      .overrideProvider(PROVIDER_REGISTRY)
      .useValue(createRegistry(opts.adapters, opts.policy));
  }
  const mod = await builder.compile();
  const app = mod.createNestApplication({ logger: false, rawBody: true });
  configureApp(app, env);
  await app.init();
  return { app, store, dataStore };
}
