// İlk import: OpenTelemetry (uç nokta yoksa no-op) diğer modüllerden önce kurulmalı.
import './observability/otel-preload';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { loadEnv } from './config/env';
import { createLogger, PinoLoggerService } from './observability/logger';
import { telemetryActive } from './observability/telemetry';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const logger = createLogger({ level: env.LOG_LEVEL, service: env.OTEL_SERVICE_NAME });
  const app = await NestFactory.create(AppModule.forRoot(env, 'api'), {
    rawBody: true,
    logger: new PinoLoggerService(logger),
  });
  configureApp(app, env, logger);
  await app.listen(env.API_PORT);
  logger.info(
    {
      port: env.API_PORT,
      providerMode: env.PROVIDER_MODE,
      paymentMode: env.PAYMENT_MODE,
      workersInApi: env.OUTBOX_TRANSPORT === 'bullmq' && env.RUN_WORKERS_IN_API,
      telemetry: telemetryActive(),
    },
    'API başladı',
  );
}

void bootstrap();
