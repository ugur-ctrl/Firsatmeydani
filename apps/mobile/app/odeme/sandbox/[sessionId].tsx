import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { mockBookingApi } from '@/api/booking';
import { CHECKOUT_OUTCOMES, type CheckoutOutcome } from '@/api/mock/settings';
import { ErrorState, SkeletonList } from '@/components/states';
import { Button, Card, Notice, Screen, T } from '@/components/ui';
import { formatMoney } from '@/lib/format';
import { colors, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

/**
 * MOCK sandbox hosted checkout sayfası. Gerçek ödeme kuruluşu sayfasının yerine geçer; KART ALANI YOKTUR.
 * Yalnız `EXPO_PUBLIC_BOOKING_API=mock` iken erişilebilir (live'da sunucunun /sandbox/checkout sayfası açılır).
 */
export default function MockSandboxCheckout() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const info = useQuery({
    queryKey: ['mockCheckout', sessionId],
    queryFn: () => mockBookingApi!.getCheckout(sessionId),
    enabled: !!mockBookingApi,
  });
  const complete = useMutation({
    mutationFn: (o: CheckoutOutcome) => mockBookingApi!.completeCheckout(sessionId, o),
    onSuccess: async () => {
      const id = info.data!.session.bookingId;
      await qc.invalidateQueries({ queryKey: ['booking', id] });
      router.replace(`/rezervasyon/${id}?odeme=donus`);
    },
  });
  if (!mockBookingApi) {
    return (
      <Screen>
        <Notice tone="danger">{tr.sandbox.onlyMock}</Notice>
      </Screen>
    );
  }
  if (info.isLoading)
    return (
      <Screen>
        <SkeletonList count={1} label={tr.sandbox.loading} />
      </Screen>
    );
  if (!info.data)
    return (
      <Screen>
        <ErrorState error={info.error} />
      </Screen>
    );
  const { session, booking } = info.data;
  return (
    <Screen testID="sandbox-odeme">
      <Notice tone="warning">
        <T variant="heading" color={colors.warningText}>
          {tr.sandbox.title}
        </T>
        <T color={colors.warningText}>{tr.sandbox.intro}</T>
      </Notice>
      <Card>
        <T>{booking.summary}</T>
        <T variant="price">{formatMoney(session.amount)}</T>
        <T variant="small" color={colors.inkMuted}>
          {tr.sandbox.session(session.id)}
        </T>
      </Card>
      {session.completed ? (
        <Notice tone="info">{tr.sandbox.completed}</Notice>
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
                accessibilityHint={o.hint}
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
