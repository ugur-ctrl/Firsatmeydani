import type { LoggerService } from '@nestjs/common';
import { trace } from '@opentelemetry/api';
import type { NextFunction, Request, Response } from 'express';
import pino, { DestinationStream, Logger } from 'pino';
import { maskText, redactPii } from '../common/security/mask';
import { currentRequestId, requestIdOf } from './request-context';

export type LogLevel = 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';

/** Yapılandırılmış alanlarda asla yazılmaması gerekenler (savunma derinliği; normalde loglanmazlar). */
const REDACT = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-guest-access-token"]',
  '*.password',
  '*.refreshToken',
  '*.accessToken',
  '*.guestAccessToken',
  '*.secret',
  '*.recoveryCodes',
];

/**
 * pino tabanlı JSON log. Her satıra istek kimliği (`requestId`) ve etkin izleme varsa `traceId`/`spanId`
 * eklenir. Mesaj metinleri ve nesneler PII maskelemesinden geçer.
 */
export function createLogger(
  opts: { level: LogLevel; service: string },
  destination?: DestinationStream,
): Logger {
  return pino(
    {
      level: opts.level,
      base: { service: opts.service },
      messageKey: 'msg',
      timestamp: pino.stdTimeFunctions.isoTime,
      redact: { paths: REDACT, censor: '[MASKELENDİ]' },
      formatters: { level: (label) => ({ level: label }) },
      mixin() {
        const requestId = currentRequestId();
        const span = trace.getActiveSpan()?.spanContext();
        return {
          ...(requestId ? { requestId } : {}),
          ...(span && span.traceId !== '00000000000000000000000000000000'
            ? { traceId: span.traceId, spanId: span.spanId }
            : {}),
        };
      },
    },
    destination,
  );
}

function text(message: unknown): string {
  if (typeof message === 'string') return maskText(message);
  if (message instanceof Error) return maskText(message.message);
  return maskText(JSON.stringify(redactPii(message)));
}

/** Nest LoggerService → pino köprüsü (bağlam = Nest bileşen adı). */
export class PinoLoggerService implements LoggerService {
  constructor(private readonly logger: Logger) {}

  log(message: unknown, context?: string): void {
    this.logger.info({ context }, text(message));
  }
  error(message: unknown, stack?: string, context?: string): void {
    this.logger.error({ context, ...(stack ? { stack: maskText(stack) } : {}) }, text(message));
  }
  warn(message: unknown, context?: string): void {
    this.logger.warn({ context }, text(message));
  }
  debug(message: unknown, context?: string): void {
    this.logger.debug({ context }, text(message));
  }
  verbose(message: unknown, context?: string): void {
    this.logger.trace({ context }, text(message));
  }
  fatal(message: unknown, context?: string): void {
    this.logger.fatal({ context }, text(message));
  }
}

const SKIP_ACCESS_LOG = /^\/v1\/health\//;

/**
 * Erişim logu: yöntem, yol (sorgu dizgisi YOK: PII içerebilir), durum, süre, istek kimliği, kullanıcı kimliği.
 */
export function accessLogMiddleware(logger: Logger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const path = req.originalUrl.split('?')[0];
      if (SKIP_ACCESS_LOG.test(path)) return;
      const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
      const userId = (req as Request & { principal?: { userId: string } }).principal?.userId;
      logger.info(
        {
          requestId: requestIdOf(req),
          http: { method: req.method, path, status: res.statusCode },
          durationMs: Math.round(durationMs * 10) / 10,
          ...(userId ? { userId } : {}),
        },
        'istek tamamlandı',
      );
    });
    next();
  };
}
