import {
  ApiError,
  type AdminBookingDetail,
  type AdminPerson,
  type BookingStatus,
  type ResolveBookingRequest,
  type StaffRefundRequest,
} from '@firsatmeydani/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Card, Chip, Notice, Row, T, TextField } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { formatMoney } from '@/lib/format';
import { staffApi } from './session';
import { FieldError, ReasonField, StaffError } from './ui';
import { isProviderReference, isValidReason, parseAmountMinor } from './validation';

/** Personel rezervasyon ayrıntısındaki formlar (kişisel veri kartı, manuel çözüm, iade talebi). */
function personLine(p: AdminPerson): string[] {
  const lines = [tr.staff.detail.person(p.type, `${p.firstName} ${p.lastName}`)];
  if (p.birthDate) lines.push(tr.staff.detail.document(tr.staff.detail.birthDate, p.birthDate));
  if (p.nationalId) lines.push(tr.staff.detail.document(tr.staff.detail.nationalId, p.nationalId));
  if (p.passport) lines.push(tr.staff.detail.document(tr.staff.detail.passport, p.passport.number));
  return lines;
}

/** Kişisel veri: FULL yalnız Destek/Yönetici (sunucu görüntülemeyi denetler); MASKED olduğu gibi gösterilir. */
export function PiiCard({ d }: { d: AdminBookingDetail }) {
  const full = d.pii.access === 'FULL';
  const people = [...(d.pii.travellers ?? []), ...(d.pii.guests ?? [])];
  return (
    <Card testID={full ? 'pii-acik' : 'pii-maskeli'}>
      <T variant="heading" role="heading">
        {tr.staff.detail.piiTitle}
      </T>
      <Notice tone={full ? 'warning' : 'info'}>
        {full ? tr.staff.detail.piiFull : tr.staff.detail.piiMasked}
      </Notice>
      <T variant="bodyStrong">{tr.staff.detail.contact}</T>
      <T selectable={full} testID="pii-eposta">
        {d.pii.contact.email}
      </T>
      {d.pii.contact.phone ? <T selectable={full}>{d.pii.contact.phone}</T> : null}
      {people.length > 0 ? (
        <T variant="bodyStrong">
          {d.pii.travellers?.length ? tr.staff.detail.travellers : tr.staff.detail.guests}
        </T>
      ) : null}
      {people.map((p, i) =>
        personLine(p).map((l, j) => (
          <T key={`${i}-${j}`} variant={j === 0 ? 'body' : 'small'} selectable={full}>
            {l}
          </T>
        )),
      )}
    </Card>
  );
}

export function ResolutionForm({
  d,
  onDone,
}: {
  d: AdminBookingDetail;
  onDone: (to: BookingStatus) => void;
}) {
  const qc = useQueryClient();
  const [target, setTarget] = useState<BookingStatus | null>(null);
  const [reason, setReason] = useState('');
  const [ref, setRef] = useState('');
  const [touched, setTouched] = useState(false);
  const [conflict, setConflict] = useState(false);
  const needsRef = target === 'CONFIRMED';
  const valid = !!target && isValidReason(reason) && (!needsRef || isProviderReference(ref));
  const resolve = useMutation({
    mutationFn: () => {
      const body: ResolveBookingRequest = {
        toStatus: target as ResolveBookingRequest['toStatus'],
        reason: reason.trim(),
        expectedVersion: d.booking.version,
        ...(needsRef ? { providerReference: ref.trim() } : {}),
      };
      return staffApi.admin.resolveBooking(d.booking.id, body);
    },
    onSuccess: (next) => {
      onDone(next.booking.status);
      qc.setQueryData(['staff', 'booking', d.booking.id], next);
      void qc.invalidateQueries({ queryKey: ['staff', 'review'] });
      void qc.invalidateQueries({ queryKey: ['staff', 'bookings'] });
    },
    onError: (err) => {
      // İyimser kilit: başka biri değiştirdiyse güncel hâli yükle, seçimi sıfırla.
      if (err instanceof ApiError && err.code === 'BOOKING_VERSION_CONFLICT') {
        setConflict(true);
        setTarget(null);
        void qc.invalidateQueries({ queryKey: ['staff', 'booking', d.booking.id] });
      }
    },
  });
  const conflictErr =
    resolve.error instanceof ApiError && resolve.error.code === 'BOOKING_VERSION_CONFLICT';
  return (
    <Card testID="cozum-formu">
      <T variant="heading" role="heading">
        {tr.staff.resolution.title}
      </T>
      <T>{tr.staff.resolution.intro}</T>
      {conflict ? (
        <Notice tone="warning" testID="cozum-cakisma">
          {tr.staff.resolution.conflict}
        </Notice>
      ) : null}
      <T variant="bodyStrong">{tr.staff.resolution.target}</T>
      <Row wrap>
        {d.allowedResolutions.map((s) => (
          <Chip
            key={s}
            label={tr.bookingStatus.labels[s]}
            selected={target === s}
            onPress={() => {
              setTarget(s);
              setConflict(false);
            }}
            testID={`cozum-hedef-${s}`}
          />
        ))}
      </Row>
      {touched && !target ? <FieldError>{tr.staff.resolution.target}</FieldError> : null}
      {needsRef ? (
        <TextField
          label={tr.staff.resolution.providerRef}
          hint={tr.staff.resolution.providerRefHint}
          value={ref}
          onChangeText={setRef}
          autoCapitalize="characters"
          error={
            touched && !isProviderReference(ref)
              ? tr.staff.resolution.providerRefRequired
              : undefined
          }
          testID="cozum-pnr"
        />
      ) : null}
      <ReasonField value={reason} onChange={setReason} touched={touched} testID="cozum-gerekce" />
      {resolve.error && !conflictErr ? <StaffError error={resolve.error} /> : null}
      <Button
        label={
          target
            ? tr.staff.resolution.submit(tr.bookingStatus.labels[target])
            : tr.staff.resolution.title
        }
        loading={resolve.isPending}
        testID="cozum-gonder"
        onPress={() => {
          setTouched(true);
          if (valid) resolve.mutate();
        }}
      />
    </Card>
  );
}

const REFUND_REASONS: StaffRefundRequest['reasonCode'][] = [
  'GOODWILL',
  'PROVIDER_REFUND',
  'SERVICE_FAILURE',
  'OTHER',
];

export function RefundRequestForm({
  bookingId,
  maxMinor,
}: {
  bookingId: string;
  maxMinor: number;
}) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState('');
  const [reasonCode, setReasonCode] = useState<StaffRefundRequest['reasonCode']>('GOODWILL');
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const minor = parseAmountMinor(amount);
  const amountOk = minor !== null && minor <= maxMinor;
  const request = useMutation({
    mutationFn: () =>
      staffApi.admin.requestRefund(bookingId, {
        amount: { amountMinor: minor!, currency: 'TRY' },
        reasonCode,
        note: note.trim(),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['staff', 'booking', bookingId] });
      void qc.invalidateQueries({ queryKey: ['staff', 'refunds'] });
    },
  });
  if (request.data) {
    return (
      <Notice tone="success" testID="iade-talebi-tamam">
        {tr.staff.refunds.requested}
      </Notice>
    );
  }
  return (
    <Card testID="iade-talebi-formu">
      <T variant="heading" role="heading">
        {tr.staff.refunds.requestTitle}
      </T>
      <TextField
        label={tr.staff.refunds.amount}
        hint={tr.staff.refunds.amountHint(formatMoney({ amountMinor: maxMinor, currency: 'TRY' }))}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        error={touched && !amountOk ? tr.staff.refunds.amountInvalid : undefined}
        testID="iade-tutar"
      />
      <T variant="bodyStrong">{tr.staff.refunds.reasonCode}</T>
      <Row wrap>
        {REFUND_REASONS.map((r) => (
          <Chip
            key={r}
            label={tr.staff.refunds.reasonCodes[r] ?? r}
            selected={reasonCode === r}
            onPress={() => setReasonCode(r)}
            testID={`iade-neden-${r}`}
          />
        ))}
      </Row>
      <ReasonField
        label={tr.staff.refunds.note}
        value={note}
        onChange={setNote}
        touched={touched}
        testID="iade-not"
      />
      {request.error ? <StaffError error={request.error} /> : null}
      <Button
        label={tr.staff.refunds.submit}
        loading={request.isPending}
        testID="iade-talebi-gonder"
        onPress={() => {
          setTouched(true);
          if (amountOk && isValidReason(note)) request.mutate();
        }}
      />
    </Card>
  );
}
