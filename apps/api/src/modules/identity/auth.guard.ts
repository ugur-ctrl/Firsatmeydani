import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ProblemException } from '../../common/problem';
import { STORE, Store } from '../store/store';
import type { UserRole } from '../store/store.types';
import type { AuthedRequest } from './principal';
import { TokenService } from './token.service';

const AUTH_META = 'firsatmeydani:auth';
const ROLES_META = 'firsatmeydani:roles';
const STAFF_META = 'firsatmeydani:staff';

/** `required`: geçerli Bearer jeton şart. `optional`: jeton yoksa misafir; varsa geçerli olmalı. */
export const Auth = (mode: 'required' | 'optional') => SetMetadata(AUTH_META, mode);
/** Rol tabanlı erişim (RBAC). `@Auth('required')` ile birlikte kullanılır. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_META, roles);

/**
 * Personel (backoffice) ucu: oturum + rol + MFA ile doğrulanmış oturum zorunlu. Her istekte kullanıcı
 * veritabanından yeniden okunur: devre dışı hesap veya geri alınmış rol jeton süresini beklemeden reddedilir.
 */
export const StaffOnly = (...roles: UserRole[]) =>
  applyDecorators(Auth('required'), Roles(...roles), SetMetadata(STAFF_META, true));

export function mfaRequired(): ProblemException {
  return new ProblemException(
    403,
    'MFA_REQUIRED',
    'İki adımlı doğrulama gerekli',
    'Bu işlem için oturumunuzu doğrulama uygulamanızdaki kodla doğrulayın.',
  );
}

export function unauthorized(detail = 'Oturum açmanız gerekiyor.'): ProblemException {
  return new ProblemException(401, 'UNAUTHORIZED', 'Kimlik doğrulanamadı', detail);
}

/** Global guard: yalnız `@Auth` işaretli uçlarda çalışır, `req.principal`'ı doldurur. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const mode = this.reflector.getAllAndOverride<'required' | 'optional' | undefined>(AUTH_META, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!mode) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    if (!header) {
      if (mode === 'required') throw unauthorized();
      return true;
    }
    const match = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/.exec(header);
    const principal = match ? await this.tokens.verifyAccess(match[1]) : null;
    // Geçersiz/süresi dolmuş jeton misafir sayılmaz: istemci yenilemeli.
    if (!principal) throw unauthorized('Erişim jetonu geçersiz veya süresi dolmuş.');
    req.principal = principal;
    return true;
  }
}

/** `@Roles(...)` ile işaretli uçlarda kullanıcının rollerinden en az biri gerekli; aksi halde 403. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_META, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!roles?.length) return true;
    const principal = ctx.switchToHttp().getRequest<AuthedRequest>().principal;
    if (!principal) throw unauthorized();
    if (!principal.roles.some((r) => roles.includes(r))) {
      throw new ProblemException(403, 'FORBIDDEN', 'Bu işlem için yetkiniz yok');
    }
    return true;
  }
}

/** `@StaffOnly` uçları: MFA'lı oturum ve veritabanındaki güncel hesap durumu/rolleri. */
@Injectable()
export class StaffGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(STORE) private readonly store: Store,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const staff = this.reflector.getAllAndOverride<boolean | undefined>(STAFF_META, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!staff) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const principal = req.principal;
    if (!principal) throw unauthorized();
    if (!principal.mfa) throw mfaRequired();
    const user = await this.store.tx((r) => r.findUserById(principal.userId));
    if (!user || user.disabledAt) throw unauthorized('Hesap devre dışı.');
    if (!user.mfaEnabledAt) throw mfaRequired();
    const required =
      this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_META, [
        ctx.getHandler(),
        ctx.getClass(),
      ]) ?? [];
    if (required.length && !user.roles.some((r) => required.includes(r))) {
      throw new ProblemException(403, 'FORBIDDEN', 'Bu işlem için yetkiniz yok');
    }
    req.principal = { ...principal, roles: user.roles };
    return true;
  }
}
