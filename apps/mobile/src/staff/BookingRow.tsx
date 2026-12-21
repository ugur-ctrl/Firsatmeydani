import type { AdminBooking } from '@firsatmeydani/api-client';
import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';
import { Card, focusRing, Row, T } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { formatInstantTR, formatMoney } from '@/lib/format';
import { colors } from '@/theme/tokens';
import { StatusBadge } from './ui';

/** Liste satırı; e-posta her rolde maskeli. Dokununca ayrıntıya gider. */
export function BookingRow({ booking: b, extra }: { booking: AdminBooking; extra?: string }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${b.summary}, ${tr.bookingStatus.labels[b.status]}`}
      onPress={() => router.push(`/personel/rezervasyonlar/${b.id}`)}
      style={(st) => focusRing(st)}
      testID={`personel-rezervasyon-${b.id}`}
    >
      <Card>
        <Row wrap>
          <StatusBadge code={b.status} label={tr.bookingStatus.labels[b.status]} />
          <T variant="small" color={colors.inkMuted}>
            {b.productType === 'FLIGHT' ? tr.staff.bookings.flight : tr.staff.bookings.hotel}
          </T>
        </Row>
        <T variant="bodyStrong">{tr.staff.bookings.line(b.summary, formatMoney(b.total))}</T>
        <T variant="small" color={colors.inkMuted} selectable>
          {tr.staff.bookings.meta(b.id, b.contactEmailMasked, formatInstantTR(b.createdAt))}
        </T>
        {extra ? <T variant="small">{extra}</T> : null}
      </Card>
    </Pressable>
  );
}
