import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { ProviderAdaptersModule } from '../provider-adapters/provider-adapters.module';
import { AdminAuditInterceptor } from './admin-audit.interceptor';
import { AdminBookingsService } from './admin-bookings.service';
import { AdminController } from './admin.controller';
import { AdminRefundsService } from './admin-refunds.service';
import { AdminRequestsService } from './admin-requests.service';
import { ReconciliationScheduler } from './reconciliation.scheduler';
import { ReconciliationService } from './reconciliation.service';
import { StaffResolutionService } from './staff-resolution.service';

/**
 * Backoffice / personel API'si. Saga ve geçiş servisleri global BookingModule'den gelir.
 * Arayüzü Aşama 5b'de (frontend) yapılacak; uçlar sözleşmede `Backoffice` etiketiyle.
 */
@Module({
  imports: [ProviderAdaptersModule, IdentityModule],
  controllers: [AdminController],
  providers: [
    AdminAuditInterceptor,
    AdminBookingsService,
    AdminRefundsService,
    AdminRequestsService,
    ReconciliationService,
    ReconciliationScheduler,
    StaffResolutionService,
  ],
})
export class AdminModule {}
