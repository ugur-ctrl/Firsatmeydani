import { useQuery } from '@tanstack/react-query';
import { SkeletonList } from '@/components/states';
import { Button, Card, Divider, T } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { formatInstantTR } from '@/lib/format';
import { BookingRow } from '@/staff/BookingRow';
import { staffApi } from '@/staff/session';
import { StaffError, StaffScreen } from '@/staff/ui';

/** Manuel inceleme kuyruğu ve tükenmiş arka plan işleri. Çözüm rezervasyon ayrıntısında yapılır. */
export default function ManualReviewQueue() {
  const queue = useQuery({
    queryKey: ['staff', 'review'],
    queryFn: () => staffApi.admin.manualReviewQueue({ limit: 50 }),
    retry: false,
  });
  return (
    <StaffScreen permission="manualReview" testID="personel-inceleme">
      <Button kind="ghost" label={tr.staff.common.refresh} onPress={() => void queue.refetch()} />
      {queue.isLoading ? <SkeletonList count={3} label={tr.staff.common.loading} /> : null}
      {queue.error ? <StaffError error={queue.error} onRetry={() => void queue.refetch()} /> : null}
      {queue.data && queue.data.items.length === 0 ? <T>{tr.staff.review.empty}</T> : null}
      {queue.data?.items.map((i) => (
        <BookingRow
          key={i.booking.id}
          booking={i.booking}
          extra={[
            tr.staff.review.reason(i.reason ?? '—'),
            tr.staff.review.since(formatInstantTR(i.since)),
            tr.staff.review.options(
              i.allowedResolutions.map((s) => tr.bookingStatus.labels[s]).join(', '),
            ),
          ].join(' · ')}
        />
      ))}
      {queue.data && queue.data.deadLetters.length > 0 ? (
        <Card>
          <T variant="heading" role="heading">
            {tr.staff.review.deadLetters}
          </T>
          <Divider />
          {queue.data.deadLetters.map((o) => (
            <T key={o.id} variant="small" selectable>
              {tr.staff.review.deadLetter(o.topic, o.aggregateId ?? '—', o.attempts)}
              {o.lastError ? ` · ${o.lastError}` : ''}
            </T>
          ))}
        </Card>
      ) : null}
    </StaffScreen>
  );
}
