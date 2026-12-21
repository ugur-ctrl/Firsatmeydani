import type { CreateBookingRequest } from '@firsatmeydani/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';
import type { ScrollViewInstance } from 'react-native';
import { bookingApi } from '@/api/booking';
import { api } from '@/api/client';
import { ErrorState, SkeletonList } from '@/components/states';
import { Card, Screen, T } from '@/components/ui';
import { BookingForm } from '@/features/booking/BookingForm';
import { formatMoney } from '@/lib/format';
import { useAuth } from '@/state/auth';
import { guestBookings } from '@/state/storage';
import { tr } from '@/i18n/tr';
import { colors } from '@/theme/tokens';

export default function TravellerInfoScreen() {
  const { offerId } = useLocalSearchParams<{ offerId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const auth = useAuth();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const offer = useQuery({ queryKey: ['offer', offerId], queryFn: () => api.getOffer(offerId) });
  const create = useMutation({
    mutationFn: (body: CreateBookingRequest) => bookingApi.createBooking(body),
    onSuccess: async (b) => {
      if (b.guestAccessToken) {
        await guestBookings.add({
          bookingId: b.id,
          guestAccessToken: b.guestAccessToken,
          summary: b.summary,
          createdAt: b.createdAt,
        });
        qc.setQueryData(['guestToken', b.id], b.guestAccessToken);
        await qc.invalidateQueries({ queryKey: ['guestBookingRefs'] });
      }
      const { guestAccessToken: _omit, ...booking } = b;
      qc.setQueryData(['booking', b.id], booking);
      if (b.status === 'PRICE_CHANGED') router.replace(`/rezervasyon/${b.id}/fiyat-onayi`);
      else if (b.status === 'AWAITING_PAYMENT') router.replace(`/rezervasyon/${b.id}/odeme`);
      else router.replace(`/rezervasyon/${b.id}`);
    },
  });

  if (offer.isLoading)
    return (
      <Screen>
        <SkeletonList count={1} label={tr.offer.loading} />
      </Screen>
    );
  if (!offer.data)
    return (
      <Screen>
        <ErrorState error={offer.error} onRetry={() => offer.refetch()} />
      </Screen>
    );
  const d = offer.data;
  return (
    <Screen testID="yolcu-bilgileri" scrollRef={scrollRef}>
      <Card>
        <T variant="bodyStrong">{tr.bookingForm.selected(formatMoney(d.offer.price.total))}</T>
        <T variant="small" color={colors.inkMuted}>
          {tr.bookingForm.nextStepNote}
          {auth.user ? '' : tr.bookingForm.guestNote}
        </T>
      </Card>
      {create.error ? <ErrorState error={create.error} /> : null}
      <BookingForm
        detail={d}
        defaultEmail={auth.user?.email}
        submitting={create.isPending}
        onSubmit={(body) => create.mutate(body)}
        scrollRef={scrollRef}
      />
    </Screen>
  );
}
