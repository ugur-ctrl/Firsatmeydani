import { maskEmail, maskPhone } from '../../common/security/mask';
import type { BookingPii } from '../booking/booking.pii';
import type { UserRole } from '../store/store.types';
import type {
  AuditEventRow,
  BookingRow,
  CancellationRequestRow,
  NotificationRow,
  OutboxRow,
  PaymentRow,
  RefundRow,
} from '../store/store.types';

/** Açık PII'yi görebilen roller (müşteriyle iletişim kuran destek ve yönetici). Diğerleri maskeli görür. */
export const FULL_PII_ROLES: ReadonlySet<UserRole> = new Set(['SUPPORT', 'ADMIN']);

export type PiiAccess = 'FULL' | 'MASKED';

export function piiAccessFor(roles: readonly UserRole[]): PiiAccess {
  return roles.some((r) => FULL_PII_ROLES.has(r)) ? 'FULL' : 'MASKED';
}

const money = (amountMinor: number, currency: string) => ({ amountMinor, currency });
const iso = (d: Date | null) => (d ? d.toISOString() : null);

export function maskName(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => `${p.slice(0, 1)}***`)
    .join(' ');
}

function maskTail(v: string, keep: number): string {
  return v.length <= keep ? '***' : `${'*'.repeat(v.length - keep)}${v.slice(-keep)}`;
}

/** PII bloğunu role göre döndürür; MASKED'da ad, iletişim, kimlik ve pasaport maskelenir, doğum tarihi gizlenir. */
export function presentPii(pii: BookingPii, access: PiiAccess) {
  if (access === 'FULL') {
    return {
      access,
      contact: pii.contact,
      ...(pii.travellers ? { travellers: pii.travellers } : {}),
      ...(pii.guests ? { guests: pii.guests } : {}),
    };
  }
  return {
    access,
    contact: { email: maskEmail(pii.contact.email), phone: maskPhone(pii.contact.phone) },
    ...(pii.travellers
      ? {
          travellers: pii.travellers.map((t) => ({
            type: t.type,
            firstName: maskName(t.firstName),
            lastName: maskName(t.lastName),
            ...(t.nationalId ? { nationalId: maskTail(t.nationalId, 2) } : {}),
            ...(t.passport ? { passport: { number: maskTail(t.passport.number, 3) } } : {}),
          })),
        }
      : {}),
    ...(pii.guests
      ? {
          guests: pii.guests.map((g) => ({
            type: g.type,
            firstName: maskName(g.firstName),
            lastName: maskName(g.lastName),
          })),
        }
      : {}),
  };
}

export function presentAdminBooking(b: BookingRow, contactEmailMasked: string) {
  return {
    id: b.id,
    status: b.status,
    paymentStatus: b.paymentStatus,
    paymentFlow: b.paymentFlow,
    productType: b.productType,
    provider: { id: b.providerId, name: b.providerName, mock: b.providerIsMock },
    providerReference: b.providerReference,
    total: money(b.totalMinor, b.currency),
    summary: b.summary,
    customer: b.userId ? { kind: 'USER' as const, userId: b.userId } : { kind: 'GUEST' as const },
    contactEmailMasked,
    version: b.version,
    expiresAt: iso(b.expiresAt),
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}

export function presentPayment(p: PaymentRow) {
  return {
    id: p.id,
    sessionId: p.sessionId,
    status: p.status,
    primary: p.primary,
    amount: money(p.amountMinor, p.currency),
    captured: money(p.capturedMinor, p.currency),
    refunded: money(p.refundedMinor, p.currency),
    pspReference: p.pspReference,
    failureCode: p.failureCode,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export function presentRefund(r: RefundRow) {
  return {
    id: r.id,
    bookingId: r.bookingId,
    paymentId: r.paymentId,
    status: r.status,
    amount: money(r.amountMinor, r.currency),
    reason: r.reason,
    pspReference: r.pspReference,
    requestedBy: r.requestedBy,
    decidedBy: r.decidedBy,
    decidedAt: iso(r.decidedAt),
    note: r.note,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export function presentAdminCancellation(c: CancellationRequestRow) {
  return {
    id: c.id,
    bookingId: c.bookingId,
    type: c.type,
    reason: c.reason,
    status: c.status,
    estimatedRefund:
      c.estimatedRefundMinor === null ? null : money(c.estimatedRefundMinor, c.currency),
    policySummary: c.policySummary,
    previousStatus: c.previousStatus,
    decidedBy: c.decidedBy,
    decidedAt: iso(c.decidedAt),
    decisionNote: c.decisionNote,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

export function presentOutbox(e: OutboxRow) {
  return {
    id: e.id,
    topic: e.topic,
    status: e.status,
    attempts: e.attempts,
    maxAttempts: e.maxAttempts,
    nextAttemptAt: e.nextAttemptAt.toISOString(),
    lastError: e.lastError,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

export function presentAudit(a: AuditEventRow) {
  return {
    id: a.id,
    at: a.at.toISOString(),
    actorType: a.actorType,
    actorId: a.actorId,
    action: a.action,
    entityType: a.entityType,
    entityId: a.entityId,
    data: a.data,
  };
}

export function presentAdminNotification(n: NotificationRow) {
  return {
    id: n.id,
    template: n.template,
    subject: n.subject,
    recipientMasked: n.recipientMasked,
    mock: true as const,
    createdAt: n.createdAt.toISOString(),
  };
}
