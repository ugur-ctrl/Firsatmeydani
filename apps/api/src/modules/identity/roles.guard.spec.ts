import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ProblemException } from '../../common/problem';
import { Roles, RolesGuard } from './auth.guard';

class Backoffice {
  @Roles('OPERATIONS', 'ADMIN')
  refund(): void {}
  open(): void {}
}

function ctx(
  handler: () => void,
  principal?: { userId: string; roles: string[] },
): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => Backoffice,
    switchToHttp: () => ({ getRequest: () => ({ principal }) }),
  } as unknown as ExecutionContext;
}

describe('RBAC @Roles guard', () => {
  const guard = new RolesGuard(new Reflector());
  const p = Backoffice.prototype;
  it('rol gerektirmeyen uç serbest', () => expect(guard.canActivate(ctx(p.open))).toBe(true));
  it('uygun rol geçer', () => {
    expect(guard.canActivate(ctx(p.refund, { userId: 'u', roles: ['OPERATIONS'] }))).toBe(true);
  });
  it('CUSTOMER 403, kimliksiz 401', () => {
    const err = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        return (e as ProblemException).status;
      }
      return 0;
    };
    expect(err(() => guard.canActivate(ctx(p.refund, { userId: 'u', roles: ['CUSTOMER'] })))).toBe(
      403,
    );
    expect(err(() => guard.canActivate(ctx(p.refund)))).toBe(401);
  });
});
