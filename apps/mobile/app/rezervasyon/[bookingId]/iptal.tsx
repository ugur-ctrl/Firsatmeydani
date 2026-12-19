import type { CancellationRequestInput } from '@firsatmeydani/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { bookingApi } from '@/api/booking';
import { ErrorState, SkeletonList } from '@/components/states';
import { Button, Card, Chip, Notice, Row, Screen, Segmented, T, TextField } from '@/components/ui';
import { useBooking } from '@/features/booking/useBooking';
import { formatMoney } from '@/lib/format';
import { cancellationMode } from '@/lib/terms';
import { colors } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

type Reason = CancellationRequestInput['reason'];
const REASONS = (Object.keys(tr.cancellation.reasons) as Reason[]).map((value) => ({
  value,
  label: tr.cancellation.reasons[value],
}));

export default function CancellationScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const booking = useBooking(bookingId);
  const [type, setType] = useState<CancellationRequestInput['type']>('CANCEL');
  const [reason, setReason] = useState<Reason | null>(null);
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const submit = useMutation({
    mutationFn: () =>
      bookingApi.requestCancellation(
        bookingId,
        { type: effectiveType, reason: reason!, ...(note.trim() ? { note: note.trim() } : {}) },
        booking.guestToken,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['booking', bookingId] }),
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
        <ErrorState error={booking.error} />
      </Screen>
    );
  const b = booking.data;
  const mode = cancellationMode(b);
  const effectiveType = mode === 'beforePayment' ? 'CANCEL' : type;

  if (submit.data) {
    const r = submit.data;
    return (
      <Screen testID="iptal-talebi-alindi">
        <Notice tone="success">
          <T variant="heading" color={colors.success}>
            {r.status === 'COMPLETED' ? tr.cancellation.cancelledTitle : tr.cancellation.received}
          </T>
          <T color={colors.success}>
            {r.status === 'COMPLETED'
              ? tr.cancellation.cancelledBody
              : tr.cancellation.receivedBody(r.id, r.type === 'CANCEL')}
          </T>
        </Notice>
        {r.policySummary ? <T>{r.policySummary}</T> : null}
        {r.estimatedRefund ? (
          <T variant="bodyStrong">{tr.cancellation.estimate(formatMoney(r.estimatedRefund))}</T>
        ) : null}
        <Button
          label={tr.cancellation.back}
          onPress={() => router.replace(`/rezervasyon/${bookingId}`)}
        />
      </Screen>
    );
  }

  return (
    <Screen testID="iptal-formu">
      <Card>
        <T variant="bodyStrong">{b.summary}</T>
        <T>{tr.cancellation.totalLine(formatMoney(b.total), b.providerReference ?? '—')}</T>
      </Card>
      {mode === null ? <Notice tone="warning">{tr.cancellation.onlyConfirmed}</Notice> : null}
      {mode === 'beforePayment' ? (
        <Notice tone="info">{tr.cancellation.beforePaymentNote}</Notice>
      ) : (
        <Segmented
          label={tr.cancellation.type}
          value={type}
          onChange={setType}
          options={[
            { value: 'CANCEL', label: tr.cancellation.cancel },
            { value: 'CHANGE', label: tr.cancellation.change },
          ]}
        />
      )}
      <T variant="bodyStrong">{tr.cancellation.reason}</T>
      <Row wrap>
        {REASONS.map((r) => (
          <Chip
            key={r.value}
            testID={`iptal-neden-${r.value}`}
            label={r.label}
            selected={reason === r.value}
            onPress={() => setReason(r.value)}
          />
        ))}
      </Row>
      {touched && !reason ? <T color={colors.danger}>{tr.cancellation.reasonRequired}</T> : null}
      <TextField
        label={tr.cancellation.note}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={1000}
        hint={effectiveType === 'CHANGE' ? tr.cancellation.changeHint : undefined}
      />
      {mode === 'afterConfirm' ? <Notice tone="info">{tr.cancellation.refundNote}</Notice> : null}
      {submit.error ? <ErrorState error={submit.error} /> : null}
      <Button
        label={
          mode === 'beforePayment'
            ? tr.cancellation.submitCancelNow
            : effectiveType === 'CANCEL'
              ? tr.cancellation.submitCancel
              : tr.cancellation.submitChange
        }
        disabled={mode === null}
        testID="iptal-gonder"
        loading={submit.isPending}
        onPress={() => {
          setTouched(true);
          if (reason) submit.mutate();
        }}
      />
    </Screen>
  );
}
