import type { Booking } from '@firsatmeydani/api-client';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { formatInstantTR, formatMoney } from '@/lib/format';
import { tr } from '@/i18n/tr';
import { BOOKING_STATUS_LABEL } from '@/lib/terms';
import { MIN_TOUCH, colors, radius, spacing } from '@/theme/tokens';
import { Badge, focusRing, Row, T } from './ui';

export function BookingListItem({ booking }: { booking: Booking }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr.bookingStatus.listA11y(
        booking.summary ?? booking.id,
        BOOKING_STATUS_LABEL[booking.status],
        formatMoney(booking.total),
      )}
      onPress={() => router.push(`/rezervasyon/${booking.id}`)}
      style={(st) => [
        {
          minHeight: MIN_TOUCH,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radius.md,
          padding: spacing.md,
          gap: spacing.xs,
        },
        focusRing(st),
      ]}
      testID={`rezervasyon-${booking.id}`}
    >
      <T variant="bodyStrong">{booking.summary ?? booking.id}</T>
      <Row wrap>
        <Badge
          label={
            booking.isConfirmed
              ? tr.bookingStatus.confirmedBadge
              : BOOKING_STATUS_LABEL[booking.status]
          }
          tone={booking.isConfirmed ? 'success' : 'neutral'}
        />
        <T variant="small" color={colors.inkMuted}>
          {formatMoney(booking.total)} · {formatInstantTR(booking.createdAt)}
        </T>
      </Row>
    </Pressable>
  );
}

export function BookingList({ items }: { items: Booking[] }) {
  return (
    <View style={{ gap: spacing.sm }}>
      {items.map((b) => (
        <BookingListItem key={b.id} booking={b} />
      ))}
    </View>
  );
}
