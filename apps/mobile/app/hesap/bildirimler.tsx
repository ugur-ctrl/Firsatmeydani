import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { bookingApi } from '@/api/booking';
import { EmptyState, ErrorState, SkeletonList } from '@/components/states';
import { Badge, Button, Card, Screen, T } from '@/components/ui';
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
        <EmptyState title="Bildirimler için giriş yapın" action={{ label: 'Giriş yap', onPress: () => router.push('/hesap/giris') }} />
      </Screen>
    );
  }
  return (
    <Screen testID="bildirimler">
      <T variant="small" color={colors.inkMuted}>
        Test sürümünde e-postalar gerçekten gönderilmez; yalnız kaydedilir ve burada listelenir.
      </T>
      {q.isLoading ? <SkeletonList count={2} label="Bildirimler yükleniyor" /> : null}
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data && q.data.items.length === 0 ? <EmptyState title="Henüz bildiriminiz yok" /> : null}
      <View style={{ gap: spacing.sm }}>
        {q.data?.items.map((n) => (
          <Card key={n.id}>
            <T variant="bodyStrong">{n.subject}</T>
            <T variant="small" color={colors.inkMuted}>
              {formatInstantTR(n.createdAt)} · E-posta
            </T>
            {n.mock ? <Badge label="Gönderilmedi (mock)" tone="mock" /> : null}
            {n.bookingId ? (
              <Button kind="ghost" label="Rezervasyonu aç" onPress={() => router.push(`/rezervasyon/${n.bookingId}`)} />
            ) : null}
          </Card>
        ))}
      </View>
    </Screen>
  );
}
