import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { requestIdOf } from '../observability/request-context';

/**
 * RFC 9457 problem details. `code` makine tarafından okunur (İngilizce, BÜYÜK_HARF),
 * `title` ve `detail` Türkçedir. `type` kararlı bir URN'dir.
 */
export interface ProblemBody {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  instance?: string;
  errors?: { path: string; message: string }[];
  [ext: string]: unknown;
}

export class ProblemException extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly title: string,
    readonly detail?: string,
    readonly extensions: Record<string, unknown> = {},
  ) {
    super(`${code}: ${detail ?? title}`);
  }
}

export function problemType(code: string): string {
  return `urn:firsatmeydani:problem:${code.toLowerCase().replace(/_/g, '-')}`;
}

const STATUS_DEFAULTS: Record<number, { code: string; title: string }> = {
  400: { code: 'BAD_REQUEST', title: 'Geçersiz istek' },
  404: { code: 'NOT_FOUND', title: 'Kaynak bulunamadı' },
  405: { code: 'METHOD_NOT_ALLOWED', title: 'Yöntem desteklenmiyor' },
  413: { code: 'PAYLOAD_TOO_LARGE', title: 'İstek gövdesi çok büyük' },
  415: { code: 'UNSUPPORTED_MEDIA_TYPE', title: 'Desteklenmeyen içerik türü' },
  429: { code: 'TOO_MANY_REQUESTS', title: 'Çok fazla istek' },
};

@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly log = new Logger('ProblemDetails');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const body = this.toProblem(exception);
    const requestId = requestIdOf(req);
    const path = req.originalUrl?.split('?')[0] ?? '';
    // instance: isteğin yolu + istek kimliği (destek kaydı ve log eşleştirmesi için).
    body.instance = requestId ? `${path}?requestId=${encodeURIComponent(requestId)}` : path;
    if (requestId) body.requestId = requestId;
    res.status(body.status).type('application/problem+json').json(body);
  }

  private toProblem(exception: unknown): ProblemBody {
    if (exception instanceof ProblemException) {
      return {
        type: problemType(exception.code),
        title: exception.title,
        status: exception.status,
        code: exception.code,
        ...(exception.detail ? { detail: exception.detail } : {}),
        ...exception.extensions,
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const def = STATUS_DEFAULTS[status] ?? {
        code: status >= 500 ? 'INTERNAL_ERROR' : 'HTTP_ERROR',
        title: status >= 500 ? 'Sunucu hatası' : 'İstek işlenemedi',
      };
      return { type: problemType(def.code), title: def.title, status, code: def.code };
    }
    this.log.error(
      exception instanceof Error ? (exception.stack ?? exception.message) : String(exception),
    );
    return {
      type: problemType('INTERNAL_ERROR'),
      title: 'Beklenmeyen sunucu hatası',
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
    };
  }
}
