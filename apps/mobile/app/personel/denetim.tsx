import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { SkeletonList } from '@/components/states';
import { Button, Card, T, TextField } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { formatInstantTR } from '@/lib/format';
import { staffApi } from '@/staff/session';
import { StaffError, StaffScreen } from '@/staff/ui';
import { colors } from '@/theme/tokens';

/** Denetim kayıtları: salt okunur, yalnız Yönetici. */
export default function StaffAudit() {
  const [entityId, setEntityId] = useState('');
  const [action, setAction] = useState('');
  const [filter, setFilter] = useState({ entityId: '', action: '' });
  const list = useInfiniteQuery({
    queryKey: ['staff', 'audit', filter],
    queryFn: ({ pageParam }) =>
      staffApi.admin.auditEvents({
        ...(filter.entityId ? { entityId: filter.entityId } : {}),
        ...(filter.action ? { action: filter.action } : {}),
        ...(pageParam ? { cursor: pageParam } : {}),
        limit: 50,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    retry: false,
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <StaffScreen permission="audit" testID="personel-denetim">
      <T>{tr.staff.audit.intro}</T>
      <TextField
        label={tr.staff.audit.entityId}
        value={entityId}
        onChangeText={setEntityId}
        autoCapitalize="none"
      />
      <TextField
        label={tr.staff.audit.action}
        value={action}
        onChangeText={setAction}
        autoCapitalize="characters"
      />
      <Button
        kind="secondary"
        label={tr.staff.common.apply}
        onPress={() =>
          setFilter({ entityId: entityId.trim(), action: action.trim().toUpperCase() })
        }
      />
      {list.isLoading ? <SkeletonList count={3} label={tr.staff.common.loading} /> : null}
      {list.error ? <StaffError error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.data && items.length === 0 ? <T>{tr.staff.common.empty}</T> : null}
      {items.map((a) => (
        <Card key={a.id}>
          <T variant="bodyStrong">{a.action}</T>
          <T variant="small" color={colors.inkMuted} selectable>
            {tr.staff.audit.line(
              a.action,
              `${a.entityType}:${a.entityId}`,
              `${a.actorType}${a.actorId ? `:${a.actorId}` : ''}`,
              formatInstantTR(a.at),
            )}
          </T>
          {a.data ? (
            <T variant="small" selectable>
              {JSON.stringify(a.data)}
            </T>
          ) : null}
        </Card>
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
