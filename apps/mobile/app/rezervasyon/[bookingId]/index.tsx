import { useLocalSearchParams, useRouter } from 'expo-router';
import { BookingHeadline, Timeline } from '@/components/booking';
import { ErrorState, SkeletonList } from '@/components/states';
import { Badge, Button, Card, Notice, Row, Screen, T } from '@/components/ui';
import { useBooking } from '@/features/booking/useBooking';
import { formatInstantTR, formatMoney } from '@/lib/format';
import { PAYMENT_STATUS_LABEL, POLLING_STATUSES } from '@/lib/terms';
import { colors } from '@/theme/tokens';

export default function BookingStatusScreen() {
  const { bookingId, odeme } = useLocalSearchParams<{ bookingId: string; odeme?: string }>();
  const router = useRouter();
  const booking = useBooking(bookingId, { poll: true });

  if (booking.isLoading) return <Screen><SkeletonList count={1} label="Rezervasyon durumu yükleniyor" /></Screen>;
  if (!booking.data) return <Screen><ErrorState error={booking.error} onRetry={() => booking.refetch()} /></Screen>;
  const b = booking.data;
  const polling = POLLING_STATUSES.includes(b.status) && b.status !== 'AWAITING_PAYMENT';
  return (
    <Screen testID="rezervasyon-durumu">
      {odeme === 'donus' && !b.isConfirmed && polling ? (
        <Notice tone="info">Ödeme sayfasından döndünüz; sonuç birkaç saniye içinde burada görünecek.</Notice>
      ) : null}
      <BookingHeadline booking={b} />
      <Card>
        <T variant="heading" accessibilityRole="header">
          {b.summary ?? 'Rezervasyon'}
        </T>
        <Row wrap>
          <Badge label={b.productType === 'FLIGHT' ? 'Uçuş' : 'Otel'} tone="info" />
          <Badge label={`Sağlayıcı: ${b.provider.name}${b.provider.mock ? ' (mock)' : ''}`} tone="mock" />
        </Row>
        <T variant="price" testID="rezervasyon-toplam">
          {formatMoney(b.total)}
        </T>
        <T variant="small" color={colors.inkMuted}>
          Toplam · vergi ve servis bedeli dahil
        </T>
        <T>Ödeme: {PAYMENT_STATUS_LABEL[b.paymentStatus]}</T>
        <T variant="small" color={colors.inkMuted}>
          Rezervasyon no: {b.id} · oluşturma {formatInstantTR(b.createdAt)}
        </T>
        {polling ? (
          <T variant="small" accessibilityLiveRegion="polite" testID="durum-izleniyor">
            Durum otomatik olarak güncelleniyor…
          </T>
        ) : null}
      </Card>
      {b.status === 'PRICE_CHANGED' ? (
        <Button label="Yeni fiyatı incele ve onayla" onPress={() => router.push(`/rezervasyon/${b.id}/fiyat-onayi`)} />
      ) : null}
      {b.status === 'AWAITING_PAYMENT' || b.status === 'PAYMENT_FAILED' ? (
        <Button
          label={b.status === 'PAYMENT_FAILED' ? 'Ödemeyi tekrar dene' : 'Ödemeye geç'}
          onPress={() => router.push(`/rezervasyon/${b.id}/odeme`)}
          testID="odemeye-gec"
        />
      ) : null}
      {b.isConfirmed ? (
        <Button
          kind="secondary"
          label="İptal veya değişiklik talebi"
          onPress={() => router.push(`/rezervasyon/${b.id}/iptal`)}
          testID="iptal-talebi"
        />
      ) : null}
      <Card>
        <T variant="heading" accessibilityRole="header">
          Zaman çizelgesi
        </T>
        <Timeline booking={b} />
      </Card>
      <Button kind="ghost" label="Ana sayfaya dön" onPress={() => router.replace('/')} />
    </Screen>
  );
}
