import { ApiError } from '@firsatmeydani/api-client';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ErrorState } from '@/components/states';
import { Badge, Button, Notice, Row, Screen, T, TextField } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { colors, spacing } from '@/theme/tokens';
import { qrMatrix } from './qr';
import { can, type Permission } from './roles';
import { staffSession, useStaffSession } from './session';
import { isValidReason } from './validation';

/** Personel ekranı çerçevesi: oturum + MFA + rol kapısı, üst bilgi çubuğu ve test ortamı uyarısı. */
export function StaffScreen({
  permission,
  testID,
  children,
}: {
  permission?: Permission;
  testID?: string;
  children: ReactNode;
}) {
  const session = useStaffSession();
  const router = useRouter();
  if (session.phase !== 'ready' || !session.user) return <Redirect href="/personel" />;
  const allowed = !permission || can(session.user, permission);
  return (
    <Screen testID={testID}>
      <View style={s.bar}>
        <T variant="small" color={colors.inkMuted} testID="personel-kimlik">
          {tr.staff.session.signedInAs(
            session.user.fullName,
            session.user.roles.map((r) => tr.staff.roles[r] ?? r).join(', '),
          )}
        </T>
        <Row wrap>
          <Button
            kind="ghost"
            label={tr.staff.common.back}
            testID="personel-geri"
            onPress={() => router.replace('/personel')}
          />
          <Button
            kind="ghost"
            label={tr.staff.session.logout}
            testID="personel-cikis"
            onPress={() => void staffSession.logout()}
          />
        </Row>
      </View>
      <Notice tone="warning">{tr.staff.testNotice}</Notice>
      {allowed ? children : <Forbidden />}
    </Screen>
  );
}

export function Forbidden() {
  return (
    <Notice tone="danger" testID="personel-yetki-yok">
      <T variant="bodyStrong" color={colors.danger} role="alert">
        {tr.staff.forbidden.title}
      </T>
      <T color={colors.danger}>{tr.staff.forbidden.body}</T>
    </Notice>
  );
}

/**
 * `/admin` hatası: 403 MFA_REQUIRED oturumu doğrulama adımına döndürür; 403 FORBIDDEN yetki yok mesajı
 * gösterir; diğer hatalar istek kimliği ve (429'da) bekleme süresiyle gösterilir.
 */
export function StaffError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  useEffect(() => {
    staffSession.handleError(error);
  }, [error]);
  if (error instanceof ApiError && error.status === 403 && error.code !== 'MFA_REQUIRED') {
    return (
      <>
        <Forbidden />
        {error.requestId ? (
          <T variant="small" color={colors.inkMuted} selectable>
            {tr.errors.requestId(error.requestId)}
          </T>
        ) : null}
      </>
    );
  }
  return <ErrorState error={error} onRetry={onRetry} />;
}

/** Zorunlu personel gerekçesi (en az 10 karakter, denetime yazılır). */
export function ReasonField({
  value,
  onChange,
  touched,
  label = tr.staff.common.reasonLabel,
  testID,
}: {
  value: string;
  onChange: (v: string) => void;
  touched: boolean;
  label?: string;
  testID?: string;
}) {
  const invalid = touched && !isValidReason(value);
  return (
    <TextField
      label={label}
      hint={tr.staff.common.reasonHint}
      value={value}
      onChangeText={onChange}
      multiline
      maxLength={500}
      error={invalid ? tr.staff.common.reasonTooShort : undefined}
      testID={testID}
    />
  );
}

export function FieldError({ children }: { children: ReactNode }) {
  return (
    <T color={colors.danger} role="alert">
      {children}
    </T>
  );
}

const STATUS_TONE: Record<string, 'neutral' | 'warning' | 'danger' | 'info' | 'success'> = {
  REQUIRES_MANUAL_REVIEW: 'warning',
  AWAITING_APPROVAL: 'warning',
  IN_REVIEW: 'warning',
  RECEIVED: 'info',
  PENDING: 'info',
  FAILED: 'danger',
  BOOKING_FAILED: 'danger',
  PAYMENT_FAILED: 'danger',
  REJECTED: 'danger',
  CONFIRMED: 'success',
  CAPTURED: 'success',
  FULFILLED: 'success',
  SUCCEEDED: 'success',
  COMPLETED: 'success',
  REFUNDED: 'success',
};

export function StatusBadge({ code, label }: { code: string; label: string }) {
  return <Badge label={label} tone={STATUS_TONE[code] ?? 'neutral'} />;
}

/** İstemcide üretilen QR (dış servis yok). Modüller View ile çizilir; web ve yerelde aynı. */
export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const matrix = useMemo(() => qrMatrix(value), [value]);
  const quiet = 4;
  const n = matrix.length + quiet * 2;
  const cell = Math.max(2, Math.floor(size / n));
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={tr.staff.mfa.qrLabel}
      testID="mfa-qr"
      style={{ padding: cell * quiet, backgroundColor: '#FFFFFF', alignSelf: 'flex-start' }}
    >
      {matrix.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {row.map((dark, c) => (
            <View
              key={c}
              style={{ width: cell, height: cell, backgroundColor: dark ? '#000000' : '#FFFFFF' }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/** Oturum gerektiren personel ekranında giriş yoksa panele (giriş adımına) yönlendirir. */
export function useStaffReady(): boolean {
  return useStaffSession().phase === 'ready';
}

const s = StyleSheet.create({
  bar: { gap: spacing.xs },
});
