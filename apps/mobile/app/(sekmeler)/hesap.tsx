import { useQueries, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { bookingApi, bookingApiMode } from '@/api/booking';
import { BookingList } from '@/components/bookingList';
import { EmptyState, ErrorState, SkeletonList } from '@/components/states';
import { Button, Card, Row, Screen, T } from '@/components/ui';
import { useAuth } from '@/state/auth';
import { guestBookings } from '@/state/storage';
import { colors } from '@/theme/tokens';

export default function AccountScreen() {
  const router = useRouter();
  const auth = useAuth();
  const mine = useQuery({
    queryKey: ['myBookings', auth.user?.id],
    queryFn: () => bookingApi.listMyBookings({ limit: 20 }),
    enabled: !!auth.user,
  });
  const guestRefs = useQuery({ queryKey: ['guestBookingRefs'], queryFn: guestBookings.list });
  const guest = useQueries({
    queries: (guestRefs.data ?? []).map((r) => ({
      queryKey: ['booking', r.bookingId],
      queryFn: () => bookingApi.getBooking(r.bookingId, r.guestAccessToken),
    })),
  });
  const guestItems = guest.flatMap((g) => (g.data ? [g.data] : []));

  return (
    <Screen testID="hesap">
      <Card>
        {auth.user ? (
          <>
            <T variant="heading" accessibilityRole="header">
              {auth.user.fullName}
            </T>
            <T color={colors.inkMuted}>{auth.user.email}</T>
            <Row wrap>
              <Button kind="secondary" label="Bildirimler" onPress={() => router.push('/hesap/bildirimler')} />
              <Button kind="ghost" label="Çıkış yap" onPress={() => auth.logout()} />
            </Row>
          </>
        ) : (
          <>
            <T variant="heading" accessibilityRole="header">
              Hesabınız
            </T>
            <T color={colors.inkMuted}>
              Giriş yaparak rezervasyon geçmişinizi ve bildirimlerinizi görebilirsiniz. Üye olmadan da
              rezervasyon yapabilirsiniz; misafir rezervasyonlarınız bu cihazda listelenir.
            </T>
            <Row wrap>
              <Button label="Giriş yap" onPress={() => router.push('/hesap/giris')} testID="giris-yap" />
              <Button kind="secondary" label="Hesap oluştur" onPress={() => router.push('/hesap/kayit')} />
            </Row>
          </>
        )}
      </Card>

      {auth.user ? (
        <Card>
          <T variant="heading" accessibilityRole="header">
            Rezervasyon geçmişi
          </T>
          {mine.isLoading ? <SkeletonList count={2} label="Rezervasyonlar yükleniyor" /> : null}
          {mine.error ? <ErrorState error={mine.error} onRetry={() => mine.refetch()} /> : null}
          {mine.data && mine.data.items.length === 0 ? (
            <EmptyState title="Henüz rezervasyonunuz yok" />
          ) : null}
          {mine.data ? <BookingList items={mine.data.items} /> : null}
        </Card>
      ) : null}

      <Card>
        <T variant="heading" accessibilityRole="header">
          Bu cihazdaki misafir rezervasyonları
        </T>
        {guestItems.length === 0 ? (
          <T color={colors.inkMuted}>Misafir olarak yaptığınız rezervasyon yok.</T>
        ) : (
          <BookingList items={guestItems} />
        )}
      </Card>

      {bookingApiMode === 'mock' ? (
        <Card>
          <T variant="heading" accessibilityRole="header">
            Geliştirici: mock senaryoları
          </T>
          <T variant="small" color={colors.inkMuted}>
            Rezervasyon/ödeme uçları şu an cihaz içi mock katmandan geliyor (EXPO_PUBLIC_BOOKING_API=mock).
          </T>
          <Button kind="secondary" label="Senaryoları ayarla" onPress={() => router.push('/hesap/gelistirici')} />
        </Card>
      ) : null}
    </Screen>
  );
}
