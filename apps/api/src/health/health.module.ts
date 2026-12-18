import { Logger, Module } from '@nestjs/common';
import { Pool } from 'pg';
import Redis from 'ioredis';
import { ENV, Env } from '../config/env';
import { HealthController } from './health.controller';
import { HealthService, PG_POOL, REDIS } from './health.service';

@Module({
  controllers: [HealthController],
  providers: [
    HealthService,
    {
      provide: PG_POOL,
      inject: [ENV],
      useFactory: (env: Env) =>
        new Pool({ connectionString: env.DATABASE_URL, max: 2, connectionTimeoutMillis: 1500 }),
    },
    {
      provide: REDIS,
      inject: [ENV],
      useFactory: (env: Env) => {
        // Otomatik bağlanır ve yeniden dener; bağlantı yokken komutlar kuyruğa alınmaz, hemen hata verir.
        const client = new Redis(env.REDIS_URL, {
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
        });
        const log = new Logger('Redis');
        client.on('error', (err: Error) => log.warn(`Redis bağlantı hatası: ${err.message}`));
        return client;
      },
    },
  ],
})
export class HealthModule {}
