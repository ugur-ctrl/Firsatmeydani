import { ApiError } from '@firsatmeydani/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { bookingApi } from '@/api/booking';
import { PriceChangeConfirm } from '@/components/booking';
import { ErrorState, SkeletonList } from '@/components/states';
import { Button, Notice, Screen } from '@/components/ui';
import { useBooking } from '@/features/booking/useBooking';
import { tr } from '@/i18n/tr';

export default function PriceChangeScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const booking = useBooking(bookingId);
  const [changedAgain, setChangedAgain] = useState(false);
  const accept = useMutation({
    mutationFn: () => {
      const b = booking.data!;
      return bookingApi.acceptPriceChange(
        bookingId,
        { acceptedTotal: b.priceChange!.newTotal },
        booking.guestToken,
      );
    },
    onSuccess: (b) => {
      qc.setQueryData(['booking', bookingId], b);
      router.replace(`/rezervasyon/${bookingId}/odeme`);
    },
    onError: async (err) => {
      if (err instanceof ApiError && err.code === 'PRICE_CHANGED_AGAIN') {
        // Sözleşme: yeni tutar problem gövdesinde yok → rezervasyonu yeniden oku, yeni tutarı tekrar sor.
        setChangedAgain(true);
        await booking.refetch();
      }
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
  if (b.status !== 'PRICE_CHANGED' || !b.priceChange) {
    return (
      <Screen>
        <Notice tone="info">{tr.priceChange.none}</Notice>
        <Button
          label={tr.priceChange.goStatus}
          onPress={() => router.replace(`/rezervasyon/${bookingId}`)}
        />
      </Screen>
    );
  }
  const otherError =
    accept.error &&
    !(accept.error instanceof ApiError && accept.error.code === 'PRICE_CHANGED_AGAIN')
      ? accept.error
      : null;
  return (
    <Screen testID="fiyat-onayi">
      <PriceChangeConfirm
        previousTotal={b.priceChange.previousTotal}
        newTotal={b.priceChange.newTotal}
        changedAgain={changedAgain}
        loading={accept.isPending || booking.isFetching}
        onAccept={() => accept.mutate()}
        onDecline={() => router.replace(`/rezervasyon/${bookingId}`)}
      />
      {otherError ? <ErrorState error={otherError} /> : null}
    </Screen>
  );
}
