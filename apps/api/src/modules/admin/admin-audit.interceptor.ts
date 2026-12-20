import {
  CallHandler,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { from, Observable, throwError } from 'rxjs';
import { catchError, mergeMap } from 'rxjs/operators';
import { CLOCK, Clock } from '../../common/clock';
import { ProblemException } from '../../common/problem';
import { requestIdOf } from '../../observability/request-context';
import { writeAudit } from '../audit/audit';
import type { AuthedRequest } from '../identity/principal';
import { STORE, Store } from '../store/store';

/**
 * Her backoffice isteği (okuma dahil) için `ADMIN_API_CALL` audit kaydı: kim, hangi uç (yol şablonu), sonuç,
 * istek kimliği. Sorgu değerleri yazılmaz (e-posta gibi PII içerebilir), yalnız anahtar adları.
 */
@Injectable()
export class AdminAuditInterceptor implements NestInterceptor {
  private readonly log = new Logger('AdminAudit');

  constructor(
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const record = (status: number) => this.record(req, status);
    return next.handle().pipe(
      mergeMap((value) => from(record(res.statusCode).then(() => value))),
      catchError((err: unknown) => {
        const status = err instanceof ProblemException ? err.status : 500;
        return from(record(status)).pipe(mergeMap(() => throwError(() => err)));
      }),
    );
  }

  private async record(req: AuthedRequest, status: number): Promise<void> {
    const principal = req.principal;
    if (!principal) return;
    const route = `${req.method} ${(req.route as { path?: string } | undefined)?.path ?? req.path}`;
    try {
      await this.store.tx((r) =>
        writeAudit(
          r,
          this.clock.now(),
          { type: 'STAFF', id: principal.userId },
          'ADMIN_API_CALL',
          { type: 'admin', id: route.slice(0, 64) },
          {
            status,
            params: req.params ?? {},
            queryKeys: Object.keys(req.query ?? {}),
            requestId: requestIdOf(req) ?? null,
          },
        ),
      );
    } catch (err) {
      this.log.error(`audit yazılamadı: ${(err as Error).message}`);
    }
  }
}
