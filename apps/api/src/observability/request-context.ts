import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface RequestContext {
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** İstemci kimliği yalnız güvenli karakterlerle ve makul uzunlukta kabul edilir (log enjeksiyonu engeli). */
const VALID_ID = /^[A-Za-z0-9._:-]{8,128}$/;

export function currentRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}

export function requestIdOf(req: Request): string | undefined {
  return (req as Request & { requestId?: string }).requestId;
}

/**
 * `X-Request-Id`: istemci geçerli bir kimlik gönderirse korunur, yoksa üretilir; yanıt başlığına, loglara
 * (AsyncLocalStorage) ve problem+json `instance`/`requestId` alanlarına yazılır.
 */
export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const requestId = incoming && VALID_ID.test(incoming) ? incoming : randomUUID();
  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  storage.run({ requestId }, next);
}

export function runWithRequestId<T>(requestId: string, fn: () => T): T {
  return storage.run({ requestId }, fn);
}
