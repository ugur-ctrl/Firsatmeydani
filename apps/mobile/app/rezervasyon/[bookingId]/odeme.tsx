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

export default function PaymentScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();
  const booking = useBooking(bookingId);
  const pay = useMutation({
    mutationFn: async () => {
      const session = await bookingApi.createPaymentSession(
        bookingId,
        { returnUrl: checkoutReturnUrl(bookingId) },
        booking.guestToken,
      );
      await openCheckout(session, router);
      return session;
    },
  });

  if (booking.isLoading) return <Screen><SkeletonList count={1} label="Rezervasyon yükleniyor" /></Screen>;
  if (!booking.data) return <Screen><ErrorState error={booking.error} onRetry={() => booking.refetch()} /></Screen>;
  const b = booking.data;
  const payable = b.status === 'AWAITING_PAYMENT' || b.status === 'PAYMENT_FAILED';
  return (
    <Screen testID="odeme">
      <Card>
        <T variant="heading" accessibilityRole="header">
          Ödeme özeti
        </T>
        <T>{b.summary}</T>
        <T variant="price" testID="odenecek-tutar">
          {formatMoney(b.total)}
        </T>
        <T variant="small" color={colors.inkMuted}>
          Toplam tutar · vergi ve servis bedeli dahil
          {b.priceVerifiedAt ? ` · fiyat ${formatInstantTR(b.priceVerifiedAt)} itibarıyla teyitli` : ''}
        </T>
        <Badge label={`Sağlayıcı: ${b.provider.name}${b.provider.mock ? ' (mock)' : ''}`} tone="mock" />
        {b.expiresAt && payable ? (
          <T variant="small">Ödeme için son an: {formatInstantTR(b.expiresAt)} (TR saati)</T>
        ) : null}
      </Card>
      {!payable ? <BookingHeadline booking={b} /> : null}
      <Notice tone="info">
        Ödeme, ödeme kuruluşunun güvenli sayfasında yapılır; kart bilgileriniz bu uygulamaya girilmez ve
        Fırsatmeydanı sunucularından geçmez. Bu test sürümünde yalnız sandbox (deneme) ödeme sayfası açılır,
        gerçek tahsilat yapılmaz.
      </Notice>
      {pay.error ? <ErrorState error={pay.error} /> : null}
      {payable ? (
        <Button
          label={`Güvenli ödeme sayfasına git (${formatMoney(b.total)})`}
          onPress={() => pay.mutate()}
          loading={pay.isPending}
          testID="odeme-sayfasina-git"
        />
      ) : (
        <Button label="Rezervasyon durumuna git" onPress={() => router.replace(`/rezervasyon/${bookingId}`)} />
      )}
    </Screen>
  );
}
