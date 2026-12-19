import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { mockBookingApi } from '@/api/booking';
import { CHECKOUT_OUTCOMES, type CheckoutOutcome } from '@/api/mock/settings';
import { ErrorState, SkeletonList } from '@/components/states';
import { Button, Card, Notice, Screen, T } from '@/components/ui';
import { formatMoney } from '@/lib/format';
import { colors, spacing } from '@/theme/tokens';

/**
 * MOCK sandbox hosted checkout sayfası. Gerçek ödeme kuruluşu sayfasının yerine geçer; KART ALANI YOKTUR.
 * Yalnız `EXPO_PUBLIC_BOOKING_API=mock` iken erişilebilir (live'da sunucunun /sandbox/checkout sayfası açılır).
 */
export default function MockSandboxCheckout() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const router = useRouter();
  const info = useQuery({
    queryKey: ['mockCheckout', sessionId],
    queryFn: () => mockBookingApi!.getCheckout(sessionId),
    enabled: !!mockBookingApi,
  });
  const complete = useMutation({
    mutationFn: (o: CheckoutOutcome) => mockBookingApi!.completeCheckout(sessionId, o),
    onSuccess: () => {
      const id = info.data!.session.bookingId;
      router.replace(`/rezervasyon/${id}?odeme=donus`);
    },
  });
  if (!mockBookingApi) {
    return (
      <Screen>
        <Notice tone="danger">Bu sayfa yalnız mock modda kullanılabilir.</Notice>
      </Screen>
    );
  }
  if (info.isLoading) return <Screen><SkeletonList count={1} label="Ödeme oturumu yükleniyor" /></Screen>;
  if (!info.data) return <Screen><ErrorState error={info.error} /></Screen>;
  const { session, booking } = info.data;
  return (
    <Screen testID="sandbox-odeme">
      <Notice tone="warning">
        <T variant="heading" color={colors.warningText}>
          SANDBOX ödeme sayfası (mock)
        </T>
        <T color={colors.warningText}>
          Bu sayfa ödeme kuruluşunun barındırılan ödeme sayfasını taklit eder. Gerçek ödeme alınmaz ve kart
          bilgisi istenmez. Test etmek istediğiniz sonucu seçin.
        </T>
      </Notice>
      <Card>
        <T>{booking.summary}</T>
        <T variant="price">{formatMoney(session.amount)}</T>
        <T variant="small" color={colors.inkMuted}>
          Oturum: {session.id}
        </T>
      </Card>
      {session.completed ? (
        <Notice tone="info">Bu ödeme oturumu tamamlandı.</Notice>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {CHECKOUT_OUTCOMES.map((o) => (
            <Card key={o.id}>
              <Button
                kind={o.id.startsWith('success') ? 'primary' : 'secondary'}
                label={o.label}
                onPress={() => complete.mutate(o.id)}
                disabled={complete.isPending}
                testID={`sandbox-${o.id}`}
              />
              <T variant="small" color={colors.inkMuted}>
                {o.hint}
              </T>
            </Card>
          ))}
        </View>
      )}
      {complete.error ? <ErrorState error={complete.error} /> : null}
    </Screen>
  );
}
