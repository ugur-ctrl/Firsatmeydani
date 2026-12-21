import { useLocalSearchParams, useRouter } from 'expo-router';
import { BookingHeadline, Timeline } from '@/components/booking';
import { ErrorState, SkeletonList } from '@/components/states';
import { Badge, Button, Card, Notice, Row, Screen, T } from '@/components/ui';
import { useBooking } from '@/features/booking/useBooking';
import { formatInstantTR, formatMoney } from '@/lib/format';
import { PAYMENT_STATUS_LABEL, POLLING_STATUSES, cancellationMode } from '@/lib/terms';
import { colors } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function BookingStatusScreen() {
  const { bookingId, odeme, result } = useLocalSearchParams<{
    bookingId: string;
    odeme?: string;
    result?: string;
  }>();
  const router = useRouter();
  const booking = useBooking(bookingId, { poll: true });

  if (booking.isLoading)
    return (
      <Screen>
        <SkeletonList count={1} label={tr.bookingStatus.loading} />
      </Screen>
    );
  if (!booking.data)
    return (
      <Screen>
        <ErrorState error={booking.error} onRetry={() => booking.refetch()} />
      </Screen>
    );
  const b = booking.data;
  const cancelMode = cancellationMode(b);
  const polling = POLLING_STATUSES.includes(b.status) && b.status !== 'AWAITING_PAYMENT';
  return (
    <Screen testID="rezervasyon-durumu">
      {odeme === 'donus' &&
      result &&
      tr.bookingStatus.paymentResult[result] &&
      b.status === 'PAYMENT_FAILED' ? (
        <Notice tone="danger">{tr.bookingStatus.paymentResult[result]}</Notice>
      ) : null}
      <BookingHeadline
        booking={b}
        note={odeme === 'donus' && !b.isConfirmed && polling ? tr.bookingStatus.returned : null}
      />
      <Card>
        <T variant="heading" accessibilityRole="header">
          {b.summary ?? tr.bookingStatus.fallbackTitle}
        </T>
        <Row wrap>
          <Badge
            label={b.productType === 'FLIGHT' ? tr.common.flight : tr.common.hotel}
            tone="info"
          />
          <Badge label={tr.common.providerWithMock(b.provider.name, b.provider.mock)} tone="mock" />
        </Row>
        <T variant="price" testID="rezervasyon-toplam">
          {formatMoney(b.total)}
        </T>
        <T variant="small" color={colors.inkMuted}>
          {tr.common.totalShort}
        </T>
        <T>{tr.bookingStatus.paymentLine(PAYMENT_STATUS_LABEL[b.paymentStatus])}</T>
        {b.status === 'PRICE_CHANGED' && b.priceChange?.expiresAt ? (
          <T variant="small" testID="fiyat-onay-son-an">
            {tr.priceChange.deadline(formatInstantTR(b.priceChange.expiresAt))}
          </T>
        ) : null}
        {polling ? (
          <T variant="small" accessibilityLiveRegion="polite" testID="durum-izleniyor">
            {tr.bookingStatus.polling}
          </T>
        ) : null}
      </Card>
      {b.status === 'PRICE_CHANGED' ? (
        <>
          <Button
            label={tr.bookingStatus.reviewPrice}
            onPress={() => router.push(`/rezervasyon/${b.id}/fiyat-onayi`)}
            testID="fiyati-incele"
          />
          <Button
            kind="secondary"
            label={tr.bookingStatus.otherOffer}
            onPress={() => router.replace('/')}
            testID="baska-teklif-sec"
          />
        </>
      ) : null}
      {b.status === 'AWAITING_PAYMENT' || b.status === 'PAYMENT_FAILED' ? (
        <Button
          label={b.status === 'PAYMENT_FAILED' ? tr.bookingStatus.payRetry : tr.bookingStatus.pay}
          onPress={() => router.push(`/rezervasyon/${b.id}/odeme`)}
          testID="odemeye-gec"
        />
      ) : null}
      {cancelMode ? (
        <Button
          kind="secondary"
          label={
            cancelMode === 'beforePayment'
              ? tr.bookingStatus.cancelBeforePayment
              : tr.bookingStatus.cancelRequest
          }
          onPress={() => router.push(`/rezervasyon/${b.id}/iptal`)}
          testID="iptal-talebi"
        />
      ) : null}
      <Card>
        <T variant="heading" accessibilityRole="header">
          {tr.bookingStatus.timeline}
        </T>
        <Timeline booking={b} />
      </Card>
      <T variant="small" color={colors.inkMuted} selectable testID="islem-no">
        {tr.bookingStatus.idLine(b.id, formatInstantTR(b.createdAt))}
      </T>
      <Button kind="ghost" label={tr.common.goHome} onPress={() => router.replace('/')} />
    </Screen>
  );
}
