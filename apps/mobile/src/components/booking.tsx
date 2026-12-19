import type { Booking, Money } from '@firsatmeydani/api-client';
import { StyleSheet, View } from 'react-native';
import { formatInstantTR, formatMoney } from '@/lib/format';
import { BOOKING_STATUS_LABEL } from '@/lib/terms';
import { colors, radius, spacing } from '@/theme/tokens';
import { Button, Card, Notice, Row, T } from './ui';

/**
 * PRICE_CHANGED onayı: eski ve yeni toplam yan yana, fark ve açık onay düğmesi.
 * Onay düğmesinin etiketi tutarı içerir — kullanıcı neyi onayladığını görür ve ekran okuyucu okur.
 */
export function PriceChangeConfirm({
  previousTotal,
  newTotal,
  onAccept,
  onDecline,
  loading,
  changedAgain,
}: {
  previousTotal: Money;
  newTotal: Money;
  onAccept: () => void;
  onDecline: () => void;
  loading?: boolean;
  /** 409 PRICE_CHANGED_AGAIN sonrası: tutar bir kez daha değişti */
  changedAgain?: boolean;
}) {
  const diff = newTotal.amountMinor - previousTotal.amountMinor;
  const diffText = formatMoney({ amountMinor: Math.abs(diff), currency: newTotal.currency });
  return (
    <View style={{ gap: spacing.md }} testID="fiyat-degisti">
      <T variant="title" accessibilityRole="header">
        Fiyat değişti
      </T>
      {changedAgain ? (
        <Notice tone="warning" testID="fiyat-yeniden-degisti">
          Siz onaylarken fiyat bir kez daha değişti. Lütfen aşağıdaki güncel tutarı kontrol edin.
        </Notice>
      ) : null}
      <T>
        Sağlayıcı (mock) yeniden fiyatlamada farklı bir tutar bildirdi. Devam etmek için yeni toplamı
        açıkça onaylamanız gerekiyor; onaylamadan ödeme alınmaz.
      </T>
      <Row style={s.compare}>
        <Card style={s.half}>
          <T variant="small" color={colors.inkMuted}>
            Önceki toplam
          </T>
          <T variant="heading" testID="eski-toplam">
            {formatMoney(previousTotal)}
          </T>
        </Card>
        <Card style={[s.half, s.newCard]}>
          <T variant="small" color={colors.inkMuted}>
            Yeni toplam
          </T>
          <T variant="heading" testID="yeni-toplam">
            {formatMoney(newTotal)}
          </T>
        </Card>
      </Row>
      <T variant="bodyStrong" testID="fiyat-farki">
        {diff > 0 ? `Fiyat ${diffText} arttı.` : diff < 0 ? `Fiyat ${diffText} düştü.` : 'Tutar aynı.'}{' '}
        Vergi ve servis bedeli dahildir.
      </T>
      <Button
        label={`Yeni fiyatı onaylıyorum: ${formatMoney(newTotal)}`}
        onPress={onAccept}
        loading={loading}
        testID="fiyati-onayla"
      />
      <Button label="Vazgeç" kind="secondary" onPress={onDecline} disabled={loading} testID="vazgec" />
    </View>
  );
}

/** Kesin rezervasyon mesajı YALNIZ `booking.isConfirmed === true` iken. */
export function BookingHeadline({ booking }: { booking: Booking }) {
  if (booking.isConfirmed === true) {
    return (
      <Notice tone="success" testID="kesin-rezervasyon">
        <T variant="heading" color={colors.success}>
          Rezervasyonunuz kesinleşti
        </T>
        <T color={colors.success}>
          Rezervasyon kodu (PNR/voucher): {booking.providerReference}
        </T>
      </Notice>
    );
  }
  const map: Partial<Record<Booking['status'], { tone: 'info' | 'warning' | 'danger'; text: string }>> = {
    PRICE_CHANGED: { tone: 'warning', text: 'Fiyat değişti. Devam etmek için yeni fiyatı onaylayın.' },
    AWAITING_PAYMENT: { tone: 'info', text: 'Ödeme bekleniyor. Rezervasyon henüz kesin değil.' },
    PAYMENT_AUTHORIZED: { tone: 'info', text: 'Ödemeniz alındı. Sağlayıcı onayı bekleniyor; rezervasyon henüz kesin değil.' },
    BOOKING_PENDING: { tone: 'info', text: 'Sağlayıcı onayı bekleniyor. Rezervasyon henüz kesin değil; onaylanınca burada ve e-postayla bildireceğiz.' },
    CONFIRMED: { tone: 'info', text: 'Sağlayıcı yanıtı işleniyor. Rezervasyon kodu gelene kadar kesin sayılmaz.' },
    PAYMENT_FAILED: { tone: 'danger', text: 'Ödeme tamamlanamadı. Kartınızdan tutar çekilmedi; tekrar deneyebilirsiniz.' },
    BOOKING_FAILED: { tone: 'danger', text: 'Sağlayıcı rezervasyonu yapamadı. Ödemeniz iade edilecek.' },
    VOID_OR_REFUND_PENDING: { tone: 'warning', text: 'Ödemeniz iade ediliyor.' },
    REFUNDED: { tone: 'warning', text: 'Rezervasyon yapılamadı; ödemenizin tamamı iade edildi.' },
    EXPIRED: { tone: 'warning', text: 'Ödeme süresi dolduğu için rezervasyon düştü.' },
    CANCELLATION_REQUESTED: { tone: 'info', text: 'İptal/değişiklik talebiniz alındı ve inceleniyor.' },
    CANCELLED: { tone: 'warning', text: 'Rezervasyon iptal edildi.' },
    REQUIRES_MANUAL_REVIEW: { tone: 'warning', text: 'Rezervasyonunuz ekibimizce inceleniyor; henüz kesin değil.' },
  };
  const m = map[booking.status] ?? { tone: 'info' as const, text: BOOKING_STATUS_LABEL[booking.status] };
  return (
    <Notice tone={m.tone} testID="rezervasyon-durum-mesaji">
      {m.text}
    </Notice>
  );
}

export function Timeline({ booking }: { booking: Booking }) {
  return (
    <View accessibilityRole="list" accessibilityLabel="Rezervasyon zaman çizelgesi" testID="zaman-cizelgesi">
      {booking.timeline.map((e, i) => {
        const last = i === booking.timeline.length - 1;
        return (
          <View key={`${e.status}-${e.at}-${i}`} style={s.item} accessibilityRole="text">
            <View style={s.rail}>
              <View style={[s.dot, last && s.dotActive]} />
              {!last ? <View style={s.line} /> : null}
            </View>
            <View style={s.body}>
              <T variant="bodyStrong">{BOOKING_STATUS_LABEL[e.status]}</T>
              <T variant="small" color={colors.inkMuted}>
                {formatInstantTR(e.at)}
              </T>
              {e.note ? <T variant="small">{e.note}</T> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  compare: { alignItems: 'stretch', flexWrap: 'wrap' },
  half: { flexGrow: 1, flexBasis: 130 },
  newCard: { borderColor: colors.primary, borderWidth: 2 },
  item: { flexDirection: 'row', gap: spacing.md },
  rail: { alignItems: 'center', width: 16 },
  dot: {
    width: 12,
    height: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.inkMuted,
    marginTop: 5,
  },
  dotActive: { backgroundColor: colors.primary, width: 14, height: 14 },
  line: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2 },
  body: { flex: 1, paddingBottom: spacing.md, gap: 2 },
});
