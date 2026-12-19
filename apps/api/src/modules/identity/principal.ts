import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { UserRole } from '../store/store.types';

export interface Principal {
  userId: string;
  roles: UserRole[];
}

export type AuthedRequest = Request & { principal?: Principal };

/** Oturumdaki kullanıcı (yoksa undefined). */
export const CurrentPrincipal = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): Principal | undefined =>
    ctx.switchToHttp().getRequest<AuthedRequest>().principal,
);

export const STAFF_ROLES: ReadonlySet<UserRole> = new Set([
  'SUPPORT',
  'OPERATIONS',
  'FINANCE',
  'ADMIN',
]);
