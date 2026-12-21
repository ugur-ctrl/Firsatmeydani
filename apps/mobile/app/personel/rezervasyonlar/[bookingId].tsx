import type { AdminBookingDetail, BookingStatus } from '@firsatmeydani/api-client';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { SkeletonList } from '@/components/states';
import { Card, Divider, Notice, Row, T } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { formatInstantTR, formatMoney } from '@/lib/format';
import { can } from '@/staff/roles';
import { staffApi, useStaffSession } from '@/staff/session';
import { PiiCard, RefundRequestForm, ResolutionForm } from '@/staff/forms';
import { StaffError, StaffScreen, StatusBadge } from '@/staff/ui';
import { colors } from '@/theme/tokens';

export default function StaffBookingDetail() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const detail = useQuery({
    queryKey: ['staff', 'booking', bookingId],
    queryFn: () => staffApi.admin.getBooking(bookingId),
    retry: false,
  });
  return (
    <StaffScreen permission="bookings" testID="personel-rezervasyon-detay">
      {detail.isLoading ? <SkeletonList count={2} label={tr.staff.common.loading} /> : null}
      {detail.error ? (
        <StaffError error={detail.error} onRetry={() => void detail.refetch()} />
      ) : null}
      {detail.data ? <DetailBody d={detail.data} /> : null}
    </StaffScreen>
  );
}

function DetailBody({ d }: { d: AdminBookingDetail }) {
  const { user } = useStaffSession();
  const [resolvedTo, setResolvedTo] = useState<BookingStatus | null>(null);
  const b = d.booking;
  const capturedLeft = d.payments.reduce(
    (sum, p) => sum + p.captured.amountMinor - p.refunded.amountMinor,
    0,
  );
  return (
    <>
      <Card testID="personel-ozet">
        <Row wrap>
          <StatusBadge code={b.status} label={tr.bookingStatus.labels[b.status]} />
          <T variant="small" color={colors.inkMuted}>
            {tr.staff.detail.version(b.version)}
          </T>
        </Row>
        <T variant="heading">{b.summary}</T>
        <Line label={tr.staff.detail.total} value={formatMoney(b.total)} />
        <Line label={tr.staff.detail.payment} value={tr.bookingStatus.payment[b.paymentStatus]} />
        <Line
          label={tr.staff.detail.provider}
          value={`${b.provider.name}${b.provider.mock ? ` (${tr.staff.common.testData.toLowerCase()})` : ''}`}
        />
        <Line
          label={tr.staff.detail.providerRef}
          value={b.providerReference ?? tr.staff.common.none}
        />
        <Line label={tr.staff.detail.created} value={formatInstantTR(b.createdAt)} />
        <T variant="small" color={colors.inkMuted} selectable>
          {b.id}
        </T>
      </Card>

      <PiiCard d={d} />

      {resolvedTo ? (
        <Notice tone="success" testID="cozum-tamam">
          {tr.staff.resolution.done(tr.bookingStatus.labels[resolvedTo])}
        </Notice>
      ) : null}
      {d.allowedResolutions.length > 0 ? (
        can(user, 'resolve') ? (
          <ResolutionForm d={d} onDone={setResolvedTo} />
        ) : (
          <Notice tone="info">{tr.staff.resolution.notAllowed}</Notice>
        )
      ) : null}

      {can(user, 'requestRefund') && capturedLeft > 0 ? (
        <RefundRequestForm bookingId={b.id} maxMinor={capturedLeft} />
      ) : null}

      <Section title={tr.staff.detail.transitions}>
        {d.transitions.map((t) => (
          <T key={`${t.at}-${t.to}`} variant="small">
            {tr.staff.detail.transition(
              t.from ? tr.bookingStatus.labels[t.from] : '—',
              tr.bookingStatus.labels[t.to],
              t.actor,
              formatInstantTR(t.at),
            )}
            {t.reason ? ` · ${t.reason}` : ''}
          </T>
        ))}
      </Section>
      <Section title={tr.staff.detail.payments} hidden={d.payments.length === 0}>
        {d.payments.map((p) => (
          <T key={p.id} variant="small" selectable>
            {tr.staff.detail.paymentLine(
              tr.bookingStatus.payment[p.status],
              formatMoney(p.amount),
              formatMoney(p.captured),
              formatMoney(p.refunded),
            )}
            {` · ${p.primary ? tr.staff.detail.primary : tr.staff.detail.secondary}`}
          </T>
        ))}
      </Section>
      <Section title={tr.staff.detail.refunds} hidden={d.refunds.length === 0}>
        {d.refunds.map((r) => (
          <T key={r.id} variant="small" selectable>
            {tr.staff.refunds.line(
              formatMoney(r.amount),
              tr.staff.refunds.statuses[r.status] ?? r.status,
              r.id,
            )}
          </T>
        ))}
      </Section>
      <Section title={tr.staff.detail.cancellations} hidden={d.cancellations.length === 0}>
        {d.cancellations.map((c) => (
          <T key={c.id} variant="small">
            {tr.staff.cancellations.line(
              tr.staff.cancellations.types[c.type] ?? c.type,
              tr.staff.cancellations.statuses[c.status] ?? c.status,
              formatInstantTR(c.createdAt),
            )}
          </T>
        ))}
      </Section>
      <Section title={tr.staff.detail.outbox} hidden={d.outbox.length === 0}>
        {d.outbox.map((o) => (
          <T key={o.id} variant="small">
            {`${o.topic} · ${o.status} · ${o.attempts}/${o.maxAttempts}`}
            {o.lastError ? ` · ${o.lastError}` : ''}
          </T>
        ))}
      </Section>
      <Section title={tr.staff.detail.notifications} hidden={d.notifications.length === 0}>
        {d.notifications.map((n) => (
          <T key={n.id} variant="small">
            {`${n.subject} · ${n.recipientMasked} · ${formatInstantTR(n.createdAt)}`}
          </T>
        ))}
      </Section>
      <Section title={tr.staff.detail.audit} hidden={d.audit.length === 0}>
        {d.audit.map((a) => (
          <T key={a.id} variant="small">
            {tr.staff.audit.line(
              a.action,
              a.entityType,
              a.actorId ?? a.actorType,
              formatInstantTR(a.at),
            )}
          </T>
        ))}
      </Section>
    </>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <T>
      <T variant="bodyStrong">{label}: </T>
      {value}
    </T>
  );
}

function Section({
  title,
  hidden,
  children,
}: {
  title: string;
  hidden?: boolean;
  children: React.ReactNode;
}) {
  if (hidden) return null;
  return (
    <Card>
      <T variant="heading" role="heading">
        {title}
      </T>
      <Divider />
      {children}
    </Card>
  );
}
