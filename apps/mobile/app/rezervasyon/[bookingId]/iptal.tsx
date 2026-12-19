import type { CancellationRequestInput } from '@firsatmeydani/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { bookingApi } from '@/api/booking';
import { ErrorState, SkeletonList } from '@/components/states';
import { Button, Card, Chip, Notice, Row, Screen, Segmented, T, TextField } from '@/components/ui';
import { useBooking } from '@/features/booking/useBooking';
import { formatMoney } from '@/lib/format';
import { colors } from '@/theme/tokens';

const REASONS: { value: CancellationRequestInput['reason']; label: string }[] = [
  { value: 'PLAN_CHANGED', label: 'Planım değişti' },
  { value: 'HEALTH', label: 'Sağlık nedeni' },
  { value: 'PRICE', label: 'Fiyat' },
  { value: 'PROVIDER_CHANGE', label: 'Sağlayıcı kaynaklı değişiklik' },
  { value: 'OTHER', label: 'Diğer' },
];

export default function CancellationScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const booking = useBooking(bookingId);
  const [type, setType] = useState<CancellationRequestInput['type']>('CANCEL');
  const [reason, setReason] = useState<CancellationRequestInput['reason'] | null>(null);
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const submit = useMutation({
    mutationFn: () =>
      bookingApi.requestCancellation(
        bookingId,
        { type, reason: reason!, ...(note.trim() ? { note: note.trim() } : {}) },
        booking.guestToken,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['booking', bookingId] }),
  });

  if (booking.isLoading) return <Screen><SkeletonList count={1} /></Screen>;
  if (!booking.data) return <Screen><ErrorState error={booking.error} /></Screen>;
  const b = booking.data;

  if (submit.data) {
    const r = submit.data;
    return (
      <Screen testID="iptal-talebi-alindi">
        <Notice tone="success">
          <T variant="heading" color={colors.success}>
            Talebiniz alındı
          </T>
          <T color={colors.success}>
            Talep no: {r.id}. {r.type === 'CANCEL' ? 'İptal' : 'Değişiklik'} talebiniz incelenecek ve sonuç
            e-postayla bildirilecek. Talep alınması iptalin gerçekleştiği anlamına gelmez.
          </T>
        </Notice>
        {r.policySummary ? <T>{r.policySummary}</T> : null}
        {r.estimatedRefund ? (
          <T variant="bodyStrong">Tahmini iade: {formatMoney(r.estimatedRefund)} (kesin tutar inceleme sonrası)</T>
        ) : null}
        <Button label="Rezervasyon durumuna dön" onPress={() => router.replace(`/rezervasyon/${bookingId}`)} />
      </Screen>
    );
  }

  return (
    <Screen testID="iptal-formu">
      <Card>
        <T variant="bodyStrong">{b.summary}</T>
        <T>Toplam: {formatMoney(b.total)} · Rezervasyon kodu: {b.providerReference ?? '—'}</T>
      </Card>
      {!b.isConfirmed ? (
        <Notice tone="warning">Yalnız kesinleşmiş rezervasyonlar için iptal veya değişiklik talebi açılabilir.</Notice>
      ) : null}
      <Segmented
        label="Talep türü"
        value={type}
        onChange={setType}
        options={[
          { value: 'CANCEL', label: 'İptal' },
          { value: 'CHANGE', label: 'Değişiklik' },
        ]}
      />
      <T variant="bodyStrong">Neden</T>
      <Row wrap>
        {REASONS.map((r) => (
          <Chip key={r.value} label={r.label} selected={reason === r.value} onPress={() => setReason(r.value)} />
        ))}
      </Row>
      {touched && !reason ? <T color={colors.danger}>Lütfen bir neden seçin.</T> : null}
      <TextField
        label="Açıklama (isteğe bağlı)"
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={1000}
        hint={type === 'CHANGE' ? 'İstediğiniz yeni tarih/saat gibi ayrıntıları yazın.' : undefined}
      />
      <Notice tone="info">
        İade tutarı tarife ve iptal koşuluna göre belirlenir; talep sonrası tahmini tutar gösterilir.
      </Notice>
      {submit.error ? <ErrorState error={submit.error} /> : null}
      <Button
        label={type === 'CANCEL' ? 'İptal talebi gönder' : 'Değişiklik talebi gönder'}
        disabled={!b.isConfirmed}
        loading={submit.isPending}
        onPress={() => {
          setTouched(true);
          if (reason) submit.mutate();
        }}
      />
    </Screen>
  );
}
