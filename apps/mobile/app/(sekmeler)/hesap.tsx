import { useQueries, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { bookingApi, bookingApiMode } from '@/api/booking';
import { config } from '@/config/env';
import { BookingList } from '@/components/bookingList';
import { EmptyState, ErrorState, SkeletonList } from '@/components/states';
import { Button, Card, Row, Screen, T } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { formatInstantTR } from '@/lib/format';
import { useAuth } from '@/state/auth';
import { useVoiceConsent } from '@/state/hooks';
import { guestBookings } from '@/state/storage';
import { colors } from '@/theme/tokens';

export default function AccountScreen() {
  const router = useRouter();
  const auth = useAuth();
  const voice = useVoiceConsent();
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
              <Button
                kind="secondary"
                label={tr.account.notifications}
                onPress={() => router.push('/hesap/bildirimler')}
              />
              <Button kind="ghost" label={tr.account.logout} onPress={() => auth.logout()} />
            </Row>
          </>
        ) : (
          <>
            <T variant="heading" accessibilityRole="header">
              {tr.account.title}
            </T>
            <T color={colors.inkMuted}>{tr.account.intro}</T>
            <Row wrap>
              <Button
                label={tr.account.login}
                onPress={() => router.push('/hesap/giris')}
                testID="giris-yap"
              />
              <Button
                kind="secondary"
                label={tr.account.register}
                onPress={() => router.push('/hesap/kayit')}
              />
            </Row>
          </>
        )}
      </Card>

      {auth.user ? (
        <Card>
          <T variant="heading" accessibilityRole="header">
            {tr.account.history}
          </T>
          {mine.isLoading ? <SkeletonList count={2} label={tr.account.historyLoading} /> : null}
          {mine.error ? <ErrorState error={mine.error} onRetry={() => mine.refetch()} /> : null}
          {mine.data && mine.data.items.length === 0 ? (
            <EmptyState title={tr.account.historyEmpty} />
          ) : null}
          {mine.data ? <BookingList items={mine.data.items} /> : null}
        </Card>
      ) : null}

      <Card>
        <T variant="heading" accessibilityRole="header">
          {tr.account.guestTitle}
        </T>
        {guestItems.length === 0 ? (
          <T color={colors.inkMuted}>{tr.account.guestEmpty}</T>
        ) : (
          <BookingList items={guestItems} />
        )}
      </Card>

      {voice.acceptedAt ? (
        <Card testID="ses-onayi-hesap">
          <T variant="heading" accessibilityRole="header">
            {tr.voice.accountTitle}
          </T>
          <T color={colors.inkMuted}>{tr.voice.accountGiven(formatInstantTR(voice.acceptedAt))}</T>
          <Button
            kind="secondary"
            label={tr.voice.withdraw}
            onPress={() => void voice.withdraw()}
            testID="ses-onayi-geri-cek"
          />
        </Card>
      ) : null}

      {bookingApiMode === 'mock' ? (
        <Card>
          <T variant="heading" accessibilityRole="header">
            {tr.account.devTitle}
          </T>
          <T variant="small" color={colors.inkMuted}>
            {tr.account.devNote}
          </T>
          <Button
            kind="secondary"
            label={tr.account.devOpen}
            onPress={() => router.push('/hesap/gelistirici')}
          />
        </Card>
      ) : null}
      {config.serverless ? null : (
        <Button
          kind="ghost"
          label={tr.staff.entry}
          testID="personel-girisi-baglanti"
          onPress={() => router.push('/personel')}
        />
      )}
      <Button
        kind="ghost"
        label={tr.account.licenses}
        testID="lisanslar-baglanti"
        onPress={() => router.push('/hesap/lisanslar')}
      />
    </Screen>
  );
}
