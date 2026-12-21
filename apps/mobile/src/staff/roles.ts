import type { User, UserRole } from '@firsatmeydani/api-client';

/** Personel rolleri (müşteri dışı). Yetki rollerin birleşimidir. */
export const STAFF_ROLES = ['SUPPORT', 'OPERATIONS', 'FINANCE', 'ADMIN'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/**
 * docs/YETKI_MATRISI.md ile birebir. Sunucu her istekte yeniden denetler; buradaki eşleme yalnız arayüzde
 * gereksiz düğme/ekran göstermemek içindir (yetkisiz istek yine 403 FORBIDDEN alır).
 */
export const PERMISSIONS = {
  bookings: ['SUPPORT', 'OPERATIONS', 'FINANCE', 'ADMIN'],
  manualReview: ['SUPPORT', 'OPERATIONS', 'ADMIN'],
  resolve: ['OPERATIONS', 'ADMIN'],
  refunds: ['OPERATIONS', 'FINANCE', 'ADMIN'],
  requestRefund: ['SUPPORT', 'OPERATIONS', 'ADMIN'],
  decideRefund: ['FINANCE', 'ADMIN'],
  cancellations: ['SUPPORT', 'OPERATIONS', 'ADMIN'],
  decideCancellation: ['OPERATIONS', 'ADMIN'],
  providers: ['SUPPORT', 'OPERATIONS', 'ADMIN'],
  reconciliation: ['FINANCE', 'ADMIN'],
  audit: ['ADMIN'],
} as const satisfies Record<string, readonly StaffRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function isStaff(user: Pick<User, 'roles'> | null | undefined): boolean {
  return !!user?.roles.some((r) => (STAFF_ROLES as readonly string[]).includes(r));
}

export function can(user: Pick<User, 'roles'> | null | undefined, permission: Permission): boolean {
  if (!user) return false;
  const allowed: readonly UserRole[] = PERMISSIONS[permission];
  return user.roles.some((r) => allowed.includes(r));
}

/** Dört göz: iade talebini oluşturan personel aynı talebi onaylayamaz/reddedemez. */
export function canDecideRefund(
  user: Pick<User, 'id' | 'roles'> | null | undefined,
  refund: { status: string; requestedBy: string | null },
): boolean {
  return (
    can(user, 'decideRefund') &&
    refund.status === 'AWAITING_APPROVAL' &&
    !!user &&
    refund.requestedBy !== user.id
  );
}

/** Sözleşmedeki varsayılan iade filtresi: açık iadeler. */
export const DEFAULT_REFUND_FILTER = 'AWAITING_APPROVAL,PENDING,FAILED';

type Decision = 'APPROVE' | 'REJECT' | 'COMPLETE';

/**
 * Sunucudaki karar tablosunun (admin-requests.service.ts) arayüz kopyası: hangi talep türü/durumunda hangi
 * kararlar gösterilir. Sunucu yine denetler (INVALID_REQUEST_STATE).
 */
const DECISIONS: Record<string, Record<string, Decision[]>> = {
  CHANGE: {
    IN_REVIEW: ['APPROVE', 'REJECT'],
    RECEIVED: ['APPROVE', 'REJECT'],
    APPROVED: ['COMPLETE', 'REJECT'],
  },
  CANCEL: { IN_REVIEW: ['REJECT', 'COMPLETE'] },
};

export function cancellationDecisions(type: string, status: string): Decision[] {
  return DECISIONS[type]?.[status] ?? [];
}
