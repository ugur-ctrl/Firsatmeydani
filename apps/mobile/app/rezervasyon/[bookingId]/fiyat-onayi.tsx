import { ApiError, type Money } from '@firsatmeydani/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { bookingApi } from '@/api/booking';
import { PriceChangeConfirm } from '@/components/booking';
import { ErrorState, SkeletonList } from '@/components/states';
import { Button, Notice, Screen, T } from '@/components/ui';
import { useBooking } from '@/features/booking/useBooking';
import { tr } from '@/i18n/tr';
import { formatInstantTR } from '@/lib/format';

export default function PriceChangeScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const booking = useBooking(bookingId);
  const [changedAgain, setChangedAgain] = useState(false);
  /** 409 PRICE_CHANGED_AGAIN gövdesindeki `currentTotal`: rezervasyon yeniden okunana kadar gösterilen tutar. */
  const [currentTotal, setCurrentTotal] = useState<Money | null>(null);
  const shownTotal = (): Money => currentTotal ?? booking.data!.priceChange!.newTotal;
  const accept = useMutation({
    mutationFn: (acceptedTotal: Money) =>
      bookingApi.acceptPriceChange(bookingId, { acceptedTotal }, booking.guestToken),
    onSuccess: (b) => {
      qc.setQueryData(['booking', bookingId], b);
      router.replace(`/rezervasyon/${bookingId}/odeme`);
    },
    onError: async (err) => {
      if (err instanceof ApiError && err.code === 'PRICE_CHANGED_AGAIN') {
        // Sözleşme 0.3.x: güncel tutar problem gövdesinde (`currentTotal`). Önce onu göster, sonra
        // rezervasyonu yeniden oku; kullanıcı yeni tutarı açıkça tekrar onaylamadan devam edilmez.
        setChangedAgain(true);
        setCurrentTotal(err.problem?.currentTotal ?? null);
        const fresh = await booking.refetch();
        const next = fresh.data?.priceChange?.newTotal;
        if (next) setCurrentTotal(next);
      } else if (err instanceof ApiError && err.problem?.bookingStatus === 'AWAITING_PAYMENT') {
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
        newTotal={shownTotal()}
        changedAgain={changedAgain}
        loading={accept.isPending || booking.isFetching}
        onAccept={() => accept.mutate(shownTotal())}
        onDecline={() => router.replace(`/rezervasyon/${bookingId}`)}
      />
      {b.priceChange.expiresAt ? (
        <T variant="small" testID="fiyat-onay-son-an">
          {tr.priceChange.deadline(formatInstantTR(b.priceChange.expiresAt))}
        </T>
      ) : null}
      {otherError ? <ErrorState error={otherError} /> : null}
    </Screen>
  );
}
