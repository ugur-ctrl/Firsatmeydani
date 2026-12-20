import type { AdminRefund, RefundStatus } from '@firsatmeydani/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { SkeletonList } from '@/components/states';
import { Button, Card, Chip, Notice, Row, T } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { formatInstantTR, formatMoney } from '@/lib/format';
import { DEFAULT_REFUND_FILTER, canDecideRefund } from '@/staff/roles';
import { staffApi, useStaffSession } from '@/staff/session';
import { ReasonField, StaffError, StaffScreen, StatusBadge } from '@/staff/ui';
import { isValidReason } from '@/staff/validation';
import { colors } from '@/theme/tokens';

const FILTERS: { value: string; label: string }[] = [
  { value: DEFAULT_REFUND_FILTER, label: tr.staff.refunds.filterDefault },
  ...(['AWAITING_APPROVAL', 'PENDING', 'FAILED', 'SUCCEEDED', 'REJECTED'] as RefundStatus[]).map(
    (s) => ({ value: s, label: tr.staff.refunds.statuses[s] ?? s }),
  ),
];

export default function StaffRefunds() {
  const [status, setStatus] = useState(DEFAULT_REFUND_FILTER);
  const list = useQuery({
    queryKey: ['staff', 'refunds', status],
    queryFn: () => staffApi.admin.listRefunds({ status, limit: 50 }),
    retry: false,
  });
  return (
    <StaffScreen permission="refunds" testID="personel-iadeler">
      <Row wrap>
        {FILTERS.map((f) => (
          <Chip
            key={f.value}
            label={f.label}
            selected={status === f.value}
            onPress={() => setStatus(f.value)}
            testID={`iade-filtre-${f.value}`}
          />
        ))}
      </Row>
      {list.isLoading ? <SkeletonList count={3} label={tr.staff.common.loading} /> : null}
      {list.error ? <StaffError error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && list.data.items.length === 0 ? <T>{tr.staff.common.empty}</T> : null}
      {list.data?.items.map((r) => (
        <RefundCard key={r.id} refund={r} />
      ))}
    </StaffScreen>
  );
}

function RefundCard({ refund: r }: { refund: AdminRefund }) {
  const { user } = useStaffSession();
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const decide = useMutation({
    mutationFn: (kind: 'approve' | 'reject') =>
      kind === 'approve'
        ? staffApi.admin.approveRefund(r.id, { note: note.trim() })
        : staffApi.admin.rejectRefund(r.id, { note: note.trim() }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['staff', 'refunds'] });
      void qc.invalidateQueries({ queryKey: ['staff', 'booking', r.bookingId] });
    },
  });
  const decidable = canDecideRefund(user, r);
  const own = r.status === 'AWAITING_APPROVAL' && !!user && r.requestedBy === user.id;
  const submit = (kind: 'approve' | 'reject') => {
    setTouched(true);
    if (isValidReason(note)) decide.mutate(kind);
  };
  return (
    <Card testID={`iade-kart-${r.id}`}>
      <Row wrap>
        <StatusBadge code={r.status} label={tr.staff.refunds.statuses[r.status] ?? r.status} />
        <T variant="bodyStrong">{formatMoney(r.amount)}</T>
      </Row>
      <T variant="small" color={colors.inkMuted} selectable>
        {tr.staff.refunds.meta(
          tr.staff.refunds.reasonCodes[r.reason.replace(/^STAFF_/, '')] ?? r.reason,
          r.requestedBy ?? 'SYSTEM',
          formatInstantTR(r.createdAt),
        )}
      </T>
      <T variant="small" selectable>
        {r.bookingId}
      </T>
      {r.note ? <T variant="small">{r.note}</T> : null}
      {decide.data ? (
        <Notice tone="success" testID="iade-karar-tamam">
          {decide.data.status === 'REJECTED'
            ? tr.staff.refunds.rejected
            : tr.staff.refunds.approved}
        </Notice>
      ) : own ? (
        <Notice tone="info" testID="iade-dort-goz">
          {tr.staff.refunds.ownRequest}
        </Notice>
      ) : decidable ? (
        <>
          <ReasonField
            label={tr.staff.refunds.decisionNote}
            value={note}
            onChange={setNote}
            touched={touched}
            testID={`iade-karar-not-${r.id}`}
          />
          {decide.error ? <StaffError error={decide.error} /> : null}
          <Row wrap>
            <Button
              label={tr.staff.refunds.approve}
              loading={decide.isPending && decide.variables === 'approve'}
              onPress={() => submit('approve')}
              testID={`iade-onayla-${r.id}`}
            />
            <Button
              kind="secondary"
              label={tr.staff.refunds.reject}
              loading={decide.isPending && decide.variables === 'reject'}
              onPress={() => submit('reject')}
              testID={`iade-reddet-${r.id}`}
            />
          </Row>
        </>
      ) : null}
    </Card>
  );
}
