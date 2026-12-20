import { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { ProblemDetailsFilter } from './common/problem';
import { Env } from './config/env';
import { accessLogMiddleware } from './observability/logger';
import { requestContextMiddleware } from './observability/request-context';

/** `TRUST_PROXY` → Express `trust proxy` değeri (false | atlama sayısı | adres/alt ağ listesi). */
export function trustProxyValue(raw: string): boolean | number | string {
  const v = raw.trim().toLowerCase();
  if (v === '' || v === 'false' || v === '0') return false;
  if (v === 'true') {
    // "true" tüm X-Forwarded-For zincirine güvenir: istemci IP'si sahtelenebilir. Bilerek reddedilir.
    throw new Error('TRUST_PROXY=true güvensiz; atlama sayısı (ör. 1) veya adres listesi verin');
  }
  if (/^\d+$/.test(v)) return Number(v);
  return raw;
}

/** Kişisel veya oturum verisi dönen yollar önbelleğe alınmaz. */
const NO_STORE = /^\/v1\/(auth|me|admin|bookings)(\/|$)/;

/** Tüm ortamlarda (testler dahil) aynı HTTP güvenlik ayarları uygulanır. */
export function configureApp(app: INestApplication, env: Env, logger?: Logger): void {
  const express = app as NestExpressApplication;
  express.set('trust proxy', trustProxyValue(env.TRUST_PROXY));
  express.disable('x-powered-by');
  app.use(requestContextMiddleware);
  if (logger) app.use(accessLogMiddleware(logger));
  app.use(
    helmet({
      // JSON API: içerik yüklemez. Sandbox ödeme sayfası kendi (nonce'lu) CSP'sini ayrıca yazar.
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"] },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
      referrerPolicy: { policy: 'no-referrer' },
      hsts: { maxAge: 31_536_000, includeSubDomains: true },
    }),
  );
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (NO_STORE.test(req.path)) res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.setGlobalPrefix('v1');
  app.useGlobalFilters(new ProblemDetailsFilter());
  const origins = env.CORS_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({
    origin: origins.length ? origins : false,
    exposedHeaders: ['X-Request-Id', 'Retry-After', 'Idempotent-Replayed'],
  });
  app.enableShutdownHooks();
}
