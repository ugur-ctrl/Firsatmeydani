import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { RateLimitGuard } from '../../common/security/rate-limiter';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthController, MeController } from './auth.controller';
import { AuthGuard, RolesGuard, StaffGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { MfaService } from './mfa.service';
import { PasswordResetService } from './password-reset.service';
import { SessionService } from './session.service';
import { TokenService } from './token.service';

/** Kimlik: kayıt/oturum/yenileme, MFA (TOTP), JWT doğrulama ve RBAC. */
@Module({
  imports: [NotificationsModule],
  controllers: [AuthController, MeController],
  providers: [
    AuthService,
    MfaService,
    TokenService,
    PasswordResetService,
    SessionService,
    // Sıra: kimlik (ucuz HMAC) → hız sınırı (kullanıcı başına kurallar kimliğe ihtiyaç duyar) → rol → personel.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: StaffGuard },
  ],
  exports: [AuthService, MfaService, TokenService, SessionService],
})
export class IdentityModule {}
