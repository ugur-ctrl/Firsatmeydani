// Ayrı işçi süreci: BullMQ outbox aktarıcısı, saga işçileri ve süre dolumu süpürücüsü. HTTP dinlemez.
// Çalıştırma: `pnpm --filter @firsatmeydani/api worker` (derlenmiş: `node dist/worker.js`).
import './observability/otel-preload-worker';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadEnv } from './config/env';
import { createLogger, PinoLoggerService } from './observability/logger';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  if (env.OUTBOX_TRANSPORT !== 'bullmq') {
    throw new Error('İşçi süreci OUTBOX_TRANSPORT=bullmq gerektirir');
  }
  const logger = createLogger({ level: env.LOG_LEVEL, service: `${env.OTEL_SERVICE_NAME}-worker` });
  const app = await NestFactory.createApplicationContext(AppModule.forRoot(env, 'worker'), {
    logger: new PinoLoggerService(logger),
  });
  app.enableShutdownHooks();
  await app.init();
  logger.info({ pid: process.pid }, 'İşçi süreci başladı');
}

void bootstrap();
