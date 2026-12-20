import type {
  AdminCancellationRequest,
  CancellationDecisionRequest,
} from '@firsatmeydani/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { SkeletonList } from '@/components/states';
import { Button, Card, Chip, Notice, Row, T } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { formatInstantTR, formatMoney } from '@/lib/format';
import { can, cancellationDecisions } from '@/staff/roles';
import { staffApi, useStaffSession } from '@/staff/session';
import { ReasonField, StaffError, StaffScreen, StatusBadge } from '@/staff/ui';
import { isValidReason } from '@/staff/validation';
import { colors } from '@/theme/tokens';

const OPEN = 'RECEIVED,IN_REVIEW,APPROVED';
const FILTERS = [
  { value: OPEN, label: tr.staff.cancellations.filterOpen },
  ...['REJECTED', 'COMPLETED'].map((s) => ({
    value: s,
    label: tr.staff.cancellations.statuses[s]!,
  })),
];

export default function StaffCancellationRequests() {
  const [status, setStatus] = useState(OPEN);
  const list = useQuery({
    queryKey: ['staff', 'cancellations', status],
    queryFn: () => staffApi.admin.listCancellationRequests({ status, limit: 50 }),
    retry: false,
  });
  return (
    <StaffScreen permission="cancellations" testID="personel-iptal-talepleri">
      <Row wrap>
        {FILTERS.map((f) => (
          <Chip
            key={f.value}
            label={f.label}
            selected={status === f.value}
            onPress={() => setStatus(f.value)}
          />
        ))}
      </Row>
      {list.isLoading ? <SkeletonList count={3} label={tr.staff.common.loading} /> : null}
      {list.error ? <StaffError error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && list.data.items.length === 0 ? <T>{tr.staff.common.empty}</T> : null}
      {list.data?.items.map((c) => (
        <RequestCard key={c.id} request={c} />
      ))}
    </StaffScreen>
  );
}

function RequestCard({ request: c }: { request: AdminCancellationRequest }) {
  const { user } = useStaffSession();
  const router = useRouter();
  const qc = useQueryClient();
  const [decision, setDecision] = useState<CancellationDecisionRequest['decision'] | null>(null);
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const decide = useMutation({
    mutationFn: () =>
      staffApi.admin.decideCancellationRequest(c.id, { decision: decision!, note: note.trim() }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['staff', 'cancellations'] });
      void qc.invalidateQueries({ queryKey: ['staff', 'booking', c.bookingId] });
    },
  });
  const options = can(user, 'decideCancellation') ? cancellationDecisions(c.type, c.status) : [];
  return (
    <Card testID={`talep-${c.id}`}>
      <Row wrap>
        <StatusBadge
          code={c.status}
          label={tr.staff.cancellations.statuses[c.status] ?? c.status}
        />
        <T variant="bodyStrong">{tr.staff.cancellations.types[c.type] ?? c.type}</T>
      </Row>
      <T variant="small" color={colors.inkMuted}>
        {`${c.reason} · ${formatInstantTR(c.createdAt)}`}
      </T>
      <T variant="small">{c.policySummary}</T>
      {c.estimatedRefund ? (
        <T variant="small">{tr.staff.cancellations.estimate(formatMoney(c.estimatedRefund))}</T>
      ) : null}
      {c.decisionNote ? <T variant="small">{c.decisionNote}</T> : null}
      <Button
        kind="ghost"
        label={`${tr.staff.common.open}: ${c.bookingId}`}
        onPress={() => router.push(`/personel/rezervasyonlar/${c.bookingId}`)}
      />
      {decide.data ? (
        <Notice tone="success">{tr.staff.cancellations.decided}</Notice>
      ) : options.length > 0 ? (
        <>
          <T variant="bodyStrong">{tr.staff.cancellations.decide}</T>
          <Row wrap>
            {options.map((o) => (
              <Chip
                key={o}
                label={tr.staff.cancellations.decisions[o] ?? o}
                selected={decision === o}
                onPress={() => setDecision(o)}
              />
            ))}
          </Row>
          <ReasonField value={note} onChange={setNote} touched={touched} />
          {decide.error ? <StaffError error={decide.error} /> : null}
          <Button
            label={tr.staff.cancellations.decide}
            disabled={!decision}
            loading={decide.isPending}
            onPress={() => {
              setTouched(true);
              if (decision && isValidReason(note)) decide.mutate();
            }}
          />
        </>
      ) : null}
    </Card>
  );
}
