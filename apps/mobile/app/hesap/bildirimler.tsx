import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { bookingApi } from '@/api/booking';
import { EmptyState, ErrorState, SkeletonList } from '@/components/states';
import { Badge, Button, Card, Screen, T } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { formatInstantTR } from '@/lib/format';
import { useAuth } from '@/state/auth';
import { colors, spacing } from '@/theme/tokens';

export default function NotificationsScreen() {
  const auth = useAuth();
  const router = useRouter();
  const q = useQuery({
    queryKey: ['notifications', auth.user?.id],
    queryFn: () => bookingApi.listMyNotifications({ limit: 50 }),
    enabled: !!auth.user,
  });
  if (!auth.user) {
    return (
      <Screen>
        <EmptyState
          title={tr.account.notificationsLogin}
          action={{ label: tr.account.login, onPress: () => router.push('/hesap/giris') }}
        />
      </Screen>
    );
  }
  return (
    <Screen testID="bildirimler">
      <T variant="small" color={colors.inkMuted}>
        {tr.account.notificationsNote}
      </T>
      {q.isLoading ? <SkeletonList count={2} label={tr.account.notificationsLoading} /> : null}
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data && q.data.items.length === 0 ? (
        <EmptyState title={tr.account.notificationsEmpty} />
      ) : null}
      <View style={{ gap: spacing.sm }}>
        {q.data?.items.map((n) => (
          <Card key={n.id}>
            <T variant="bodyStrong">{n.subject}</T>
            <T variant="small" color={colors.inkMuted}>
              {tr.account.notificationMeta(formatInstantTR(n.createdAt))}
            </T>
            {n.mock ? <Badge label={tr.account.notSent} tone="mock" /> : null}
            {n.bookingId ? (
              <Button
                kind="ghost"
                label={tr.account.openBooking}
                onPress={() => router.push(`/rezervasyon/${n.bookingId}`)}
              />
            ) : null}
          </Card>
        ))}
      </View>
    </Screen>
  );
}
