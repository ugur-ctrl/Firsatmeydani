import { ApiError } from '@firsatmeydani/api-client';
import { useMutation } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { bookingApi } from '@/api/booking';
import { BookingHeadline } from '@/components/booking';
import { ErrorState, SkeletonList } from '@/components/states';
import { Badge, Button, Card, Notice, Screen, T } from '@/components/ui';
import { checkoutReturnUrl, openCheckout } from '@/features/booking/checkout';
import { useBooking } from '@/features/booking/useBooking';
import { formatInstantTR, formatMoney } from '@/lib/format';
import { colors } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function PaymentScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();
  const booking = useBooking(bookingId);
  const open = () =>
    bookingApi.createPaymentSession(
      bookingId,
      { returnUrl: checkoutReturnUrl(bookingId) },
      booking.guestToken,
    );
  const pay = useMutation({
    mutationFn: async () => {
      let session;
      try {
        session = await open();
      } catch (err) {
        // Fiyat teyidi 15 dk'dan eskiydi: sunucu fiyatı yeniden aldı. Rezervasyonu yeniden oku;
        // fiyat aynıysa yeni anahtarla bir kez daha dene, değiştiyse onay ekranına git.
        if (!(err instanceof ApiError) || err.code !== 'PRICE_REVALIDATION_REQUIRED') throw err;
        const fresh = (await booking.refetch()).data;
        if (fresh?.status === 'PRICE_CHANGED') {
          router.replace(`/rezervasyon/${bookingId}/fiyat-onayi`);
          return null;
        }
        if (fresh?.status !== 'AWAITING_PAYMENT') throw err;
        session = await open();
      }
      await openCheckout(session, router);
      return session;
    },
  });

  if (booking.isLoading)
    return (
      <Screen>
        <SkeletonList count={1} label={tr.bookingStatus.loadingShort} />
      </Screen>
    );
  if (!booking.data)
    return (
      <Screen>
        <ErrorState error={booking.error} onRetry={() => booking.refetch()} />
      </Screen>
    );
  const b = booking.data;
  const payable = b.status === 'AWAITING_PAYMENT' || b.status === 'PAYMENT_FAILED';
  return (
    <Screen testID="odeme">
      <Card>
        <T variant="heading" accessibilityRole="header">
          {tr.payment.summary}
        </T>
        <T>{b.summary}</T>
        <T variant="price" testID="odenecek-tutar">
          {formatMoney(b.total)}
        </T>
        <T variant="small" color={colors.inkMuted}>
          {tr.common.totalShort}
          {b.priceVerifiedAt ? tr.payment.verifiedAt(formatInstantTR(b.priceVerifiedAt)) : ''}
        </T>
        <Badge label={tr.common.providerWithMock(b.provider.name, b.provider.mock)} tone="mock" />
        {b.expiresAt && payable ? (
          <T variant="small">{tr.payment.deadline(formatInstantTR(b.expiresAt))}</T>
        ) : null}
      </Card>
      {!payable ? <BookingHeadline booking={b} /> : null}
      <Notice tone="info">{tr.payment.hostedNotice}</Notice>
      {pay.error ? <ErrorState error={pay.error} /> : null}
      {pay.error instanceof ApiError && pay.error.code === 'PRICE_REVALIDATION_REQUIRED' ? (
        <Button
          label={tr.bookingStatus.reopenOffer}
          onPress={() => router.replace(`/teklif/${b.offerId}`)}
          testID="teklifi-yeniden-ac"
        />
      ) : null}
      {payable ? (
        <Button
          label={tr.payment.go(formatMoney(b.total))}
          onPress={() => pay.mutate()}
          loading={pay.isPending}
          testID="odeme-sayfasina-git"
        />
      ) : (
        <Button
          label={tr.payment.goStatus}
          onPress={() => router.replace(`/rezervasyon/${bookingId}`)}
        />
      )}
    </Screen>
  );
}
