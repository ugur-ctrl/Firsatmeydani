import type { ReconciliationReport } from '@firsatmeydani/api-client';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Button, Card, Divider, Notice, Row, T, TextField } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { formatMoney } from '@/lib/format';
import { staffApi } from '@/staff/session';
import { FieldError, StaffError, StaffScreen } from '@/staff/ui';
import { parseRange, toTrDate } from '@/staff/validation';

/** Mutabakat raporu (en fazla 31 gün; test verisi). Varsayılan: son 7 gün. */
export default function StaffReconciliation() {
  const now = new Date();
  const [from, setFrom] = useState(toTrDate(new Date(now.getTime() - 6 * 86_400_000)));
  const [to, setTo] = useState(toTrDate(now));
  const [touched, setTouched] = useState(false);
  const range = parseRange(from, to);
  const run = useMutation({
    mutationFn: () => {
      if (!range.ok) throw new Error('range');
      return staffApi.admin.reconciliation({ from: range.from, to: range.to });
    },
  });
  return (
    <StaffScreen permission="reconciliation" testID="personel-mutabakat">
      <Row wrap>
        <Badge label={tr.staff.common.testData} tone="mock" />
      </Row>
      <T>{tr.staff.reconciliation.intro}</T>
      <TextField
        label={tr.staff.reconciliation.from}
        value={from}
        onChangeText={setFrom}
        testID="mutabakat-baslangic"
      />
      <TextField
        label={tr.staff.reconciliation.to}
        value={to}
        onChangeText={setTo}
        testID="mutabakat-bitis"
      />
      {touched && !range.ok ? (
        <FieldError>
          {range.error === 'tooLong'
            ? tr.staff.reconciliation.rangeTooLong
            : tr.staff.reconciliation.rangeInvalid}
        </FieldError>
      ) : null}
      <Button
        label={tr.staff.reconciliation.run}
        loading={run.isPending}
        testID="mutabakat-getir"
        onPress={() => {
          setTouched(true);
          if (range.ok) run.mutate();
        }}
      />
      {run.error ? <StaffError error={run.error} /> : null}
      {run.data ? <Report r={run.data} /> : null}
    </StaffScreen>
  );
}

function Report({ r }: { r: ReconciliationReport }) {
  return (
    <>
      <Card testID="mutabakat-rapor">
        <T variant="bodyStrong">
          {tr.staff.reconciliation.totals(r.totals.bookings, r.totals.payments, r.totals.refunds)}
        </T>
        <T>{`${tr.staff.reconciliation.captured}: ${formatMoney(r.totals.captured)}`}</T>
        <T>{`${tr.staff.reconciliation.refunded}: ${formatMoney(r.totals.refunded)}`}</T>
        <T>{`${tr.staff.reconciliation.net}: ${formatMoney(r.totals.net)}`}</T>
        <T>{`${tr.staff.reconciliation.authorizedOpen}: ${formatMoney(r.totals.authorizedOpen)}`}</T>
      </Card>
      {r.truncated ? <Notice tone="warning">{tr.staff.reconciliation.truncated}</Notice> : null}
      <Card>
        <T variant="heading" role="heading">
          {tr.staff.reconciliation.mismatches}
        </T>
        <Divider />
        {r.mismatches.length === 0 ? <T>{tr.staff.reconciliation.noMismatch}</T> : null}
        {r.mismatches.map((m, i) => (
          <T key={`${m.bookingId}-${m.kind}-${i}`} variant="small" selectable>
            {`${tr.staff.reconciliation.severity[m.severity] ?? m.severity} · ${m.kind} · ${m.bookingId} · ${m.detail}`}
          </T>
        ))}
      </Card>
    </>
  );
}
