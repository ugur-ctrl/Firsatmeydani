import { Global, Inject, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { ENV, Env } from '../../config/env';
import { PII_CIPHER, PiiCipher } from './pii-cipher';
import { RATE_LIMITER, RedisRateLimiter } from './rate-limiter';

export const RATE_LIMIT_REDIS = Symbol('RATE_LIMIT_REDIS');

/** PII şifreleme anahtarlığı ve Redis tabanlı istek sınırlayıcı (tüm modüllere açık). */
@Global()
@Module({
  providers: [
    {
      provide: PII_CIPHER,
      inject: [ENV],
      useFactory: (env: Env) =>
        new PiiCipher(
          env.PII_KEY_VERSION,
          env.PII_ENCRYPTION_KEY,
          env.PII_ENCRYPTION_KEY_PREVIOUS && env.PII_KEY_VERSION_PREVIOUS
            ? { version: env.PII_KEY_VERSION_PREVIOUS, keyB64: env.PII_ENCRYPTION_KEY_PREVIOUS }
            : undefined,
        ),
    },
    {
      provide: RATE_LIMIT_REDIS,
      inject: [ENV],
      useFactory: (env: Env) => {
        const client = new Redis(env.REDIS_URL, {
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          lazyConnect: false,
        });
        const log = new Logger('RateLimitRedis');
        client.on('error', (err: Error) => log.warn(`Redis bağlantı hatası: ${err.message}`));
        return client;
      },
    },
    {
      provide: RATE_LIMITER,
      inject: [RATE_LIMIT_REDIS],
      useFactory: (redis: Redis) => new RedisRateLimiter(redis),
    },
  ],
  exports: [PII_CIPHER, RATE_LIMITER],
})
export class SecurityModule implements OnModuleDestroy {
  constructor(@Inject(RATE_LIMIT_REDIS) private readonly redis: Pick<Redis, 'quit'>) {}

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }
}
