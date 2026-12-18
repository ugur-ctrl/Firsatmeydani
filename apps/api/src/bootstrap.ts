import { INestApplication } from '@nestjs/common';
import helmet from 'helmet';
import { Env } from './config/env';

/** Tüm ortamlarda (testler dahil) aynı HTTP güvenlik ayarları uygulanır. */
export function configureApp(app: INestApplication, env: Env): void {
  app.use(helmet());
  app.setGlobalPrefix('v1');
  const origins = env.CORS_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({ origin: origins.length ? origins : false });
  app.enableShutdownHooks();
}
