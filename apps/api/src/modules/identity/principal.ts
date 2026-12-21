import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { UserRole } from '../store/store.types';

export interface Principal {
  userId: string;
  roles: UserRole[];
  /** Oturum TOTP/kurtarma kodu ile doğrulandı mı (personel uçları için zorunlu). */
  mfa: boolean;
  /** Oturum kimliği (yenileme jetonu ailesi, `sid` iddiası). */
  sessionId?: string;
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

export function isStaff(roles: readonly UserRole[]): boolean {
  return roles.some((r) => STAFF_ROLES.has(r));
}
