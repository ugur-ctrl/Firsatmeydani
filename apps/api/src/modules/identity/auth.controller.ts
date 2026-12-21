import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ENV, Env } from '../../config/env';
import { RateLimit } from '../../common/security/rate-limiter';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { NotificationService } from '../notifications/notification.service';
import { Auth, mfaRequired } from './auth.guard';
import {
  LoginInput,
  loginSchema,
  pageQuerySchema,
  mfaCodeSchema,
  MfaVerifyInput,
  mfaVerifySchema,
  PasswordResetConfirmInput,
  passwordResetConfirmSchemaFor,
  passwordResetRequestSchema,
  RegisterInput,
  registerSchemaFor,
  refreshSchema,
  sessionIdParamSchema,
} from './auth.schemas';
import { PasswordResetService } from './password-reset.service';
import { SessionService } from './session.service';
import { MfaService } from './mfa.service';
import { AuthService } from './auth.service';
import { CurrentPrincipal, Principal } from './principal';

@Controller('auth')
export class AuthController {
  private readonly registerPipe: ZodValidationPipe<ReturnType<typeof registerSchemaFor>>;
  private readonly resetConfirmPipe: ZodValidationPipe<
    ReturnType<typeof passwordResetConfirmSchemaFor>
  >;

  constructor(
    private readonly auth: AuthService,
    private readonly mfa: MfaService,
    private readonly resets: PasswordResetService,
    @Inject(ENV) env: Env,
  ) {
    this.registerPipe = new ZodValidationPipe(registerSchemaFor(env.PASSWORD_MIN_LENGTH));
    this.resetConfirmPipe = new ZodValidationPipe(
      passwordResetConfirmSchemaFor(env.PASSWORD_MIN_LENGTH),
    );
  }

  @Post('register')
  @RateLimit({ name: 'auth-register', limit: 10, windowSec: 600 })
  register(@Body() raw: unknown) {
    return this.auth.register(this.registerPipe.transform(raw) as RegisterInput);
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

  // ------------------------------------------------------------ Parola sıfırlama

  /** Hesap varlığı sızdırılmaz: kayıtlı olsun olmasın 202. Bağlantı mock e-posta ile (gönderilmez). */
  @Post('password-reset/request')
  @HttpCode(202)
  @RateLimit(
    { name: 'auth-reset-request', limit: 10, windowSec: 900 },
    { name: 'auth-reset-request', limit: 3, windowSec: 900, bodyKey: 'email' },
  )
  async passwordResetRequest(
    @Body(new ZodValidationPipe(passwordResetRequestSchema)) body: { email: string },
  ): Promise<void> {
    await this.resets.request(body.email);
  }

  @Post('password-reset/confirm')
  @HttpCode(204)
  @RateLimit(
    { name: 'auth-reset-confirm', limit: 10, windowSec: 900 },
    { name: 'auth-reset-confirm', limit: 5, windowSec: 900, bodyKey: 'token' },
  )
  async passwordResetConfirm(@Body() raw: unknown): Promise<void> {
    await this.resets.confirm(this.resetConfirmPipe.transform(raw) as PasswordResetConfirmInput);
  }

  // ------------------------------------------------------------ MFA (personel)

  @Post('mfa/setup')
  @HttpCode(200)
  @Auth('required')
  @RateLimit({ name: 'auth-mfa-setup', limit: 5, windowSec: 600, perUser: true })
  mfaSetup(@CurrentPrincipal() principal: Principal) {
    return this.mfa.setup(principal.userId);
  }

  @Post('mfa/activate')
  @HttpCode(200)
  @Auth('required')
  @RateLimit({ name: 'auth-mfa', limit: 5, windowSec: 60, perUser: true })
  mfaActivate(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodValidationPipe(mfaCodeSchema)) body: { code: string },
  ) {
    return this.mfa.activate(principal.userId, body.code);
  }

  @Post('mfa/verify')
  @HttpCode(200)
  @Auth('required')
  @RateLimit({ name: 'auth-mfa', limit: 5, windowSec: 60, perUser: true })
  mfaVerify(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodValidationPipe(mfaVerifySchema)) body: MfaVerifyInput,
  ) {
    return this.mfa.verify(principal.userId, body, principal.sessionId);
  }

  @Post('mfa/recovery-codes')
  @HttpCode(200)
  @Auth('required')
  @RateLimit({ name: 'auth-mfa-setup', limit: 5, windowSec: 600, perUser: true })
  async mfaRecoveryCodes(@CurrentPrincipal() principal: Principal) {
    if (!principal.mfa) throw mfaRequired();
    return this.mfa.regenerateRecoveryCodes(principal.userId);
  }
}

@Controller('me')
@Auth('required')
export class MeController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    @Inject(NotificationService) private readonly notifications: NotificationService,
  ) {}

  /** Açık oturumlar (cihazlar). `current`: bu isteğin oturumu. */
  @Get('sessions')
  @RateLimit({ name: 'me-sessions', limit: 60, windowSec: 60, perUser: true })
  listSessions(@CurrentPrincipal() principal: Principal) {
    return this.sessions.listOwn(principal);
  }

  /** Diğer tüm oturumları kapatır (bu oturum açık kalır). */
  @Post('sessions/revoke-others')
  @HttpCode(200)
  @RateLimit({ name: 'me-sessions-write', limit: 10, windowSec: 60, perUser: true })
  revokeOtherSessions(@CurrentPrincipal() principal: Principal) {
    return this.sessions.revokeOthers(principal);
  }

  /** Tek oturumu kapatır (geçerli oturum da kapatılabilir: çıkış). */
  @Delete('sessions/:sessionId')
  @HttpCode(204)
  @RateLimit({ name: 'me-sessions-write', limit: 10, windowSec: 60, perUser: true })
  async revokeSession(
    @CurrentPrincipal() principal: Principal,
    @Param('sessionId', new ZodValidationPipe(sessionIdParamSchema)) sessionId: string,
  ): Promise<void> {
    await this.sessions.revokeOwn(principal, sessionId);
  }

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
