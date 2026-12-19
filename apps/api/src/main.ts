import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { loadEnv } from './config/env';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule.forRoot(env), { rawBody: true });
  configureApp(app, env);
  await app.listen(env.API_PORT);
  new Logger('Bootstrap').log(
    `API ${env.API_PORT} portunda (sağlayıcı=${env.PROVIDER_MODE}, ödeme=${env.PAYMENT_MODE})`,
  );
}

void bootstrap();
