import { Body, Controller, Get, HttpCode, Inject, Post, Query } from '@nestjs/common';
import { RateLimit } from '../../common/security/rate-limiter';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { NotificationService } from '../notifications/notification.service';
import { Auth } from './auth.guard';
import {
  LoginInput,
  loginSchema,
  pageQuerySchema,
  RegisterInput,
  registerSchema,
  refreshSchema,
} from './auth.schemas';
import { AuthService } from './auth.service';
import { CurrentPrincipal, Principal } from './principal';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @RateLimit({ name: 'auth-register', limit: 10, windowSec: 600 })
  register(@Body(new ZodValidationPipe(registerSchema)) body: RegisterInput) {
    return this.auth.register(body);
  }

  @Post('login')
  @HttpCode(200)
  @RateLimit(
    { name: 'auth-login', limit: 20, windowSec: 60 },
    { name: 'auth-login', limit: 5, windowSec: 60, bodyKey: 'email' },
  )
  login(@Body(new ZodValidationPipe(loginSchema)) body: LoginInput) {
    return this.auth.login(body);
  }

  @Post('refresh')
  @HttpCode(200)
  @RateLimit({ name: 'auth-refresh', limit: 30, windowSec: 60 })
  refresh(@Body(new ZodValidationPipe(refreshSchema)) body: { refreshToken: string }) {
    return this.auth.refresh(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  @Auth('required')
  async logout(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodValidationPipe(refreshSchema)) body: { refreshToken: string },
  ): Promise<void> {
    await this.auth.logout(principal.userId, body.refreshToken);
  }
}

@Controller('me')
@Auth('required')
export class MeController {
  constructor(
    private readonly auth: AuthService,
    @Inject(NotificationService) private readonly notifications: NotificationService,
  ) {}

  @Get()
  me(@CurrentPrincipal() principal: Principal) {
    return this.auth.me(principal.userId);
  }

  @Get('notifications')
  list(
    @CurrentPrincipal() principal: Principal,
    @Query(new ZodValidationPipe(pageQuerySchema)) q: { cursor?: string; limit: number },
  ) {
    return this.notifications.listForUser(principal.userId, q.cursor ?? null, q.limit);
  }
}
