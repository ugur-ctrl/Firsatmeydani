import { useQuery } from '@tanstack/react-query';
import { SkeletonList } from '@/components/states';
import { Badge, Button, Card, Row, T } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { formatInstantTR } from '@/lib/format';
import { staffApi } from '@/staff/session';
import { StaffError, StaffScreen } from '@/staff/ui';
import { colors } from '@/theme/tokens';

const TONE = { up: 'success', degraded: 'warning', down: 'danger', unknown: 'neutral' } as const;

/** Sağlayıcı sağlığı, devre kesici ve yetenekler. Tüm sağlayıcılar test verisi (mock adapter). */
export default function StaffProviders() {
  const q = useQuery({
    queryKey: ['staff', 'providers'],
    queryFn: () => staffApi.admin.providers(),
    retry: false,
  });
  return (
    <StaffScreen permission="providers" testID="personel-saglayicilar">
      <Button kind="ghost" label={tr.staff.common.refresh} onPress={() => void q.refetch()} />
      {q.isLoading ? <SkeletonList count={3} label={tr.staff.common.loading} /> : null}
      {q.error ? <StaffError error={q.error} onRetry={() => void q.refetch()} /> : null}
      {q.data ? (
        <T variant="small" color={colors.inkMuted}>
          {tr.staff.providers.checkedAt(formatInstantTR(q.data.checkedAt))}
        </T>
      ) : null}
      {q.data?.providers.map((p) => (
        <Card key={p.id} testID={`saglayici-${p.id}`}>
          <Row wrap>
            <T variant="bodyStrong">{p.name}</T>
            <Badge
              label={tr.staff.providers.statuses[p.status] ?? p.status}
              tone={TONE[p.status]}
            />
            {p.mock ? <Badge label={tr.staff.common.testData} tone="mock" /> : null}
          </Row>
          <T variant="small">
            {[
              p.type === 'FLIGHT' ? tr.staff.bookings.flight : tr.staff.bookings.hotel,
              tr.staff.providers.latency(p.latencyMs),
              tr.staff.providers.circuit(p.circuit),
              tr.staff.providers.failures(p.resilience.consecutiveFailures),
            ].join(' · ')}
          </T>
          {p.errorCode ? (
            <T variant="small" color={colors.danger}>
              {p.errorCode}
            </T>
          ) : null}
          <T variant="small" color={colors.inkMuted}>
            {tr.staff.providers.capabilities(p.capabilities.supported.join(', '))}
          </T>
        </Card>
      ))}
    </StaffScreen>
  );
}
