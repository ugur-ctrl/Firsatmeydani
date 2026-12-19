import type { Booking } from '@firsatmeydani/api-client';
import { useQuery } from '@tanstack/react-query';
import { bookingApi } from '@/api/booking';
import { POLLING_STATUSES } from '@/lib/terms';
import { useAuth } from '@/state/auth';
import { guestBookings } from '@/state/storage';

/** Rezervasyonu (oturum jetonu veya bu cihazdaki misafir jetonuyla) okur; ara durumlarda düzenli yeniler. */
export function useBooking(bookingId: string, opts: { poll?: boolean } = {}) {
  // Ödeme sayfasından tam sayfa dönüşte (web, live) üye oturumu önce yenilenmeli; yoksa ilk istek 401 olur.
  const { ready } = useAuth();
  const token = useQuery({
    queryKey: ['guestToken', bookingId],
    queryFn: () => guestBookings.tokenFor(bookingId),
    staleTime: Infinity,
  });
  const booking = useQuery<Booking>({
    queryKey: ['booking', bookingId],
    queryFn: () => bookingApi.getBooking(bookingId, token.data ?? null),
    enabled: token.isSuccess && ready,
    // Durum ekranı (ör. ödeme sayfasından dönüş) her açılışta sunucudaki güncel durumu okur.
    refetchOnMount: opts.poll ? 'always' : true,
    refetchInterval: (q) =>
      opts.poll && q.state.data && POLLING_STATUSES.includes(q.state.data.status) ? 2000 : false,
  });
  return { ...booking, guestToken: token.data ?? null };
}
