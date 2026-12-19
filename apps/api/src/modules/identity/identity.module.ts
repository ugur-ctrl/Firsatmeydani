import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { RateLimitGuard } from '../../common/security/rate-limiter';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthController, MeController } from './auth.controller';
import { AuthGuard, RolesGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';

/** Kimlik: kayıt/oturum/yenileme, JWT doğrulama ve RBAC. Global guard sırası: rate limit → kimlik → rol. */
@Module({
  imports: [NotificationsModule],
  controllers: [AuthController, MeController],
  providers: [
    AuthService,
    TokenService,
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AuthService, TokenService],
})
export class IdentityModule {}
