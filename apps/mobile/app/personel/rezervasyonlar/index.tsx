import type { BookingStatus } from '@firsatmeydani/api-client';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { SkeletonList } from '@/components/states';
import { Button, Chip, Row, T, TextField } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { staffApi } from '@/staff/session';
import { BookingRow } from '@/staff/BookingRow';
import { StaffError, StaffScreen } from '@/staff/ui';

const FILTERS: (BookingStatus | null)[] = [
  null,
  'REQUIRES_MANUAL_REVIEW',
  'VOID_OR_REFUND_PENDING',
  'CANCELLATION_REQUESTED',
  'FULFILLED',
  'BOOKING_FAILED',
];

/** Personel rezervasyon listesi: e-posta HER ROLDE maskeli (`contactEmailMasked`). */
export default function StaffBookings() {
  const [status, setStatus] = useState<BookingStatus | null>(null);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const list = useInfiniteQuery({
    queryKey: ['staff', 'bookings', status, query],
    queryFn: ({ pageParam }) =>
      staffApi.admin.searchBookings({
        ...(status ? { status } : {}),
        ...(query.length >= 3 ? { q: query } : {}),
        ...(pageParam ? { cursor: pageParam } : {}),
        limit: 20,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    retry: false,
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <StaffScreen permission="bookings" testID="personel-rezervasyonlar">
      <TextField
        label={tr.staff.bookings.search}
        hint={tr.staff.bookings.searchHint}
        value={q}
        onChangeText={setQ}
        autoCapitalize="none"
        onSubmitEditing={() => setQuery(q.trim())}
        testID="personel-arama"
      />
      <Button kind="secondary" label={tr.staff.common.apply} onPress={() => setQuery(q.trim())} />
      <T variant="bodyStrong">{tr.staff.bookings.status}</T>
      <Row wrap>
        {FILTERS.map((f) => (
          <Chip
            key={f ?? 'all'}
            label={f ? tr.bookingStatus.labels[f] : tr.staff.bookings.allStatuses}
            selected={status === f}
            onPress={() => setStatus(f)}
            testID={`filtre-${f ?? 'tumu'}`}
          />
        ))}
      </Row>
      {list.isLoading ? <SkeletonList count={3} label={tr.staff.common.loading} /> : null}
      {list.error ? <StaffError error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && items.length === 0 ? <T>{tr.staff.common.empty}</T> : null}
      {items.map((b) => (
        <BookingRow key={b.id} booking={b} />
      ))}
      {list.hasNextPage ? (
        <Button
          kind="ghost"
          label={tr.staff.common.more}
          loading={list.isFetchingNextPage}
          onPress={() => void list.fetchNextPage()}
        />
      ) : null}
    </StaffScreen>
  );
}
