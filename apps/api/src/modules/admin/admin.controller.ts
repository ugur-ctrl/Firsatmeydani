import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  UseInterceptors,
} from '@nestjs/common';
import { CLOCK, Clock } from '../../common/clock';
import { RateLimit } from '../../common/security/rate-limiter';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { StaffOnly } from '../identity/auth.guard';
import { CurrentPrincipal, Principal } from '../identity/principal';
import { providersHealthDetailed } from '../provider-adapters/providers.controller';
import { PROVIDER_REGISTRY, ProviderRegistry } from '../provider-adapters/provider-registry';
import { STORE, Store } from '../store/store';
import { AdminAuditInterceptor } from './admin-audit.interceptor';
import { AdminBookingsService } from './admin-bookings.service';
import { AdminRefundsService } from './admin-refunds.service';
import { AdminRequestsService } from './admin-requests.service';
import { presentAudit } from './admin.presenter';
import {
  AdminBookingQuery,
  adminBookingQuerySchema,
  AuditQueryInput,
  auditQuerySchema,
  cancellationDecisionSchema,
  CancellationDecisionInput,
  cancellationQuerySchema,
  decisionNoteSchema,
  pageOnlySchema,
  reconciliationQuerySchema,
  refundQuerySchema,
  ResolveInput,
  resolveSchema,
  StaffRefundInput,
  staffRefundSchema,
  StaffSessionRevokeInput,
  staffSessionRevokeSchema,
  userIdParamSchema,
} from './admin.schemas';
import { SessionService } from '../identity/session.service';
import { ReconciliationService } from './reconciliation.service';
import { StaffResolutionService } from './staff-resolution.service';

/**
 * Backoffice API (`/v1/admin`). Tüm uçlar: oturum + rol (docs/YETKI_MATRISI.md) + MFA ile doğrulanmış oturum,
 * kullanıcı başına sıkı hız sınırı ve her çağrı için audit kaydı. Yetki matrisi tek yerde:
 * `ADMIN_ROLES` (testler aynı tabloyu kullanır).
 */
export const ADMIN_ROLES = {
  searchBookings: ['SUPPORT', 'OPERATIONS', 'FINANCE', 'ADMIN'],
  getBooking: ['SUPPORT', 'OPERATIONS', 'FINANCE', 'ADMIN'],
  manualReview: ['SUPPORT', 'OPERATIONS', 'ADMIN'],
  resolveBooking: ['OPERATIONS', 'ADMIN'],
  listRefunds: ['OPERATIONS', 'FINANCE', 'ADMIN'],
  requestRefund: ['SUPPORT', 'OPERATIONS', 'ADMIN'],
  approveRefund: ['FINANCE', 'ADMIN'],
  rejectRefund: ['FINANCE', 'ADMIN'],
  listCancellationRequests: ['SUPPORT', 'OPERATIONS', 'ADMIN'],
  decideCancellationRequest: ['OPERATIONS', 'ADMIN'],
  providers: ['SUPPORT', 'OPERATIONS', 'ADMIN'],
  reconciliation: ['FINANCE', 'ADMIN'],
  auditEvents: ['ADMIN'],
  listStaffSessions: ['ADMIN'],
  revokeStaffSessions: ['ADMIN'],
} as const;

const READ_LIMIT = { name: 'admin-read', limit: 120, windowSec: 60, perUser: true };
const WRITE_LIMIT = { name: 'admin-write', limit: 30, windowSec: 60, perUser: true };

@Controller('admin')
@UseInterceptors(AdminAuditInterceptor)
export class AdminController {
  constructor(
    private readonly bookings: AdminBookingsService,
    private readonly resolution: StaffResolutionService,
    private readonly refunds: AdminRefundsService,
    private readonly requests: AdminRequestsService,
    private readonly reconciliation: ReconciliationService,
    private readonly sessions: SessionService,
    @Inject(STORE) private readonly store: Store,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(PROVIDER_REGISTRY) private readonly registry: ProviderRegistry,
  ) {}

  @Get('bookings')
  @StaffOnly(...ADMIN_ROLES.searchBookings)
  @RateLimit(READ_LIMIT)
  searchBookings(@Query(new ZodValidationPipe(adminBookingQuerySchema)) q: AdminBookingQuery) {
    return this.bookings.search(q);
  }

  @Get('bookings/:bookingId')
  @StaffOnly(...ADMIN_ROLES.getBooking)
  @RateLimit(READ_LIMIT)
  getBooking(@CurrentPrincipal() p: Principal, @Param('bookingId') id: string) {
    return this.bookings.detail(p, id);
  }

  @Get('manual-review')
  @StaffOnly(...ADMIN_ROLES.manualReview)
  @RateLimit(READ_LIMIT)
  manualReview(
    @Query(new ZodValidationPipe(pageOnlySchema)) q: { cursor?: string; limit: number },
  ) {
    return this.bookings.manualReview(q.cursor ?? null, q.limit);
  }

  @Post('bookings/:bookingId/resolution')
  @HttpCode(200)
  @StaffOnly(...ADMIN_ROLES.resolveBooking)
  @RateLimit(WRITE_LIMIT)
  async resolve(
    @CurrentPrincipal() p: Principal,
    @Param('bookingId') id: string,
    @Body(new ZodValidationPipe(resolveSchema)) body: ResolveInput,
  ) {
    await this.resolution.resolve(p, id, body);
    return this.bookings.detail(p, id);
  }

  @Get('refunds')
  @StaffOnly(...ADMIN_ROLES.listRefunds)
  @RateLimit(READ_LIMIT)
  listRefunds(
    @Query(new ZodValidationPipe(refundQuerySchema))
    q: {
      status?: ('AWAITING_APPROVAL' | 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REJECTED')[];
      cursor?: string;
      limit: number;
    },
  ) {
    return this.refunds.list(q.status, q.cursor ?? null, q.limit);
  }

  @Post('bookings/:bookingId/refunds')
  @HttpCode(201)
  @StaffOnly(...ADMIN_ROLES.requestRefund)
  @RateLimit(WRITE_LIMIT)
  requestRefund(
    @CurrentPrincipal() p: Principal,
    @Param('bookingId') id: string,
    @Body(new ZodValidationPipe(staffRefundSchema)) body: StaffRefundInput,
  ) {
    return this.refunds.request(p, id, body);
  }

  @Post('refunds/:refundId/approve')
  @HttpCode(200)
  @StaffOnly(...ADMIN_ROLES.approveRefund)
  @RateLimit(WRITE_LIMIT)
  approveRefund(
    @CurrentPrincipal() p: Principal,
    @Param('refundId') id: string,
    @Body(new ZodValidationPipe(decisionNoteSchema)) body: { note: string },
  ) {
    return this.refunds.decide(p, id, true, body.note);
  }

  @Post('refunds/:refundId/reject')
  @HttpCode(200)
  @StaffOnly(...ADMIN_ROLES.rejectRefund)
  @RateLimit(WRITE_LIMIT)
  rejectRefund(
    @CurrentPrincipal() p: Principal,
    @Param('refundId') id: string,
    @Body(new ZodValidationPipe(decisionNoteSchema)) body: { note: string },
  ) {
    return this.refunds.decide(p, id, false, body.note);
  }

  @Get('cancellation-requests')
  @StaffOnly(...ADMIN_ROLES.listCancellationRequests)
  @RateLimit(READ_LIMIT)
  listCancellationRequests(
    @Query(new ZodValidationPipe(cancellationQuerySchema))
    q: {
      status?: ('RECEIVED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'COMPLETED')[];
      type?: 'CANCEL' | 'CHANGE';
      cursor?: string;
      limit: number;
    },
  ) {
    return this.requests.list(q.status, q.type, q.cursor ?? null, q.limit);
  }

  @Post('cancellation-requests/:requestId/decision')
  @HttpCode(200)
  @StaffOnly(...ADMIN_ROLES.decideCancellationRequest)
  @RateLimit(WRITE_LIMIT)
  decideCancellationRequest(
    @CurrentPrincipal() p: Principal,
    @Param('requestId') id: string,
    @Body(new ZodValidationPipe(cancellationDecisionSchema)) body: CancellationDecisionInput,
  ) {
    return this.requests.decide(p, id, body);
  }

  @Get('providers')
  @StaffOnly(...ADMIN_ROLES.providers)
  @RateLimit(READ_LIMIT)
  providers() {
    return providersHealthDetailed(this.registry, this.clock);
  }

  @Get('reconciliation')
  @StaffOnly(...ADMIN_ROLES.reconciliation)
  @RateLimit({ name: 'admin-report', limit: 10, windowSec: 60, perUser: true })
  reconcile(
    @Query(new ZodValidationPipe(reconciliationQuerySchema)) q: { from: string; to: string },
  ) {
    return this.reconciliation.report(new Date(q.from), new Date(q.to));
  }

  /** ADMIN: personelin açık oturumları (ASVS V3.3.4). */
  @Get('staff/:userId/sessions')
  @StaffOnly(...ADMIN_ROLES.listStaffSessions)
  @RateLimit(READ_LIMIT)
  listStaffSessions(@Param('userId', new ZodValidationPipe(userIdParamSchema)) userId: string) {
    return this.sessions.listForStaff(userId);
  }

  /** ADMIN: personelin bir/tüm oturumlarını gerekçeyle kapatır; audit `STAFF_SESSIONS_REVOKED`. */
  @Post('staff/:userId/sessions/revoke')
  @HttpCode(200)
  @StaffOnly(...ADMIN_ROLES.revokeStaffSessions)
  @RateLimit(WRITE_LIMIT)
  revokeStaffSessions(
    @CurrentPrincipal() p: Principal,
    @Param('userId', new ZodValidationPipe(userIdParamSchema)) userId: string,
    @Body(new ZodValidationPipe(staffSessionRevokeSchema)) body: StaffSessionRevokeInput,
  ) {
    return this.sessions.revokeForStaff(p, userId, body);
  }

  /** Audit kaydı yalnız okunur: güncelleme/silme ucu yoktur; veritabanında da tetikleyiciyle engellenir. */
  @Get('audit-events')
  @StaffOnly(...ADMIN_ROLES.auditEvents)
  @RateLimit(READ_LIMIT)
  async auditEvents(@Query(new ZodValidationPipe(auditQuerySchema)) q: AuditQueryInput) {
    const page = await this.store.tx((r) =>
      r.queryAudit(
        {
          ...(q.entityType ? { entityType: q.entityType } : {}),
          ...(q.entityId ? { entityId: q.entityId } : {}),
          ...(q.actorId ? { actorId: q.actorId } : {}),
          ...(q.action ? { action: q.action } : {}),
          ...(q.from ? { from: new Date(q.from) } : {}),
          ...(q.to ? { to: new Date(q.to) } : {}),
        },
        q.cursor ?? null,
        q.limit,
      ),
    );
    return { items: page.items.map(presentAudit), nextCursor: page.nextCursor };
  }
}
