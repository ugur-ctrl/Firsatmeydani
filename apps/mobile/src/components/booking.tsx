import type { Booking, Money } from '@firsatmeydani/api-client';
import { useEffect } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { formatInstantTR, formatMoney } from '@/lib/format';
import { tr } from '@/i18n/tr';
import { BOOKING_STATUS_LABEL } from '@/lib/terms';
import { colors, radius, spacing, themedStyles } from '@/theme/tokens';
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
        {tr.priceChange.title}
      </T>
      {changedAgain ? (
        <Notice tone="warning" testID="fiyat-yeniden-degisti">
          {tr.priceChange.changedAgain}
        </Notice>
      ) : null}
      <T>{tr.priceChange.intro}</T>
      <Row style={s.compare}>
        <Card style={s.half}>
          <T variant="small" color={colors.inkMuted}>
            {tr.priceChange.previous}
          </T>
          <T variant="heading" testID="eski-toplam">
            {formatMoney(previousTotal)}
          </T>
        </Card>
        <Card style={[s.half, s.newCard]}>
          <T variant="small" color={colors.inkMuted}>
            {tr.priceChange.next}
          </T>
          <T variant="heading" testID="yeni-toplam">
            {formatMoney(newTotal)}
          </T>
        </Card>
      </Row>
      <T variant="bodyStrong" testID="fiyat-farki">
        {diff > 0
          ? tr.priceChange.up(diffText)
          : diff < 0
            ? tr.priceChange.down(diffText)
            : tr.priceChange.same}{' '}
        {tr.priceChange.inclusive}
      </T>
      <Button
        label={tr.priceChange.accept(formatMoney(newTotal))}
        onPress={onAccept}
        loading={loading}
        testID="fiyati-onayla"
      />
      <Button
        label={tr.priceChange.decline}
        kind="secondary"
        onPress={onDecline}
        disabled={loading}
        testID="vazgec"
      />
    </View>
  );
}

/** Kullanıcının iptal talebinden sonraki iade durumları için mesaj (yoksa null). */
function afterCancellationText(b: Booking): string | null {
  if (!b.timeline.some((e) => e.status === 'CANCELLATION_REQUESTED')) return null;
  const t = tr.bookingStatus.headlineAfterCancel;
  if (b.status === 'REFUNDED')
    return b.paymentStatus === 'PARTIALLY_REFUNDED' ? t.PARTIALLY_REFUNDED : t.REFUNDED;
  if (b.status === 'VOID_OR_REFUND_PENDING') return t.VOID_OR_REFUND_PENDING;
  if (b.status === 'REQUIRES_MANUAL_REVIEW') return t.REQUIRES_MANUAL_REVIEW;
  return null;
}

/** Kesin rezervasyon mesajı YALNIZ `booking.isConfirmed === true` iken. */
/**
 * Durum mesajı. `note` (ör. "Ödeme sayfasından döndünüz") aynı kutuda, mesajın altında gösterilir (FG-15).
 */
export function BookingHeadline({ booking, note }: { booking: Booking; note?: string | null }) {
  const confirmed = booking.isConfirmed === true;
  const ref = booking.providerReference;
  // FG-01: iOS'ta canlı bölge yok; kesinleşme bir kez duyurulur (metin değişmedikçe tekrar okunmaz).
  useEffect(() => {
    if (confirmed && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(
        `${tr.bookingStatus.confirmedTitle}. ${tr.bookingStatus.confirmedCode(ref)}`,
      );
    }
  }, [confirmed, ref]);
  if (confirmed) {
    return (
      <Notice tone="success" testID="kesin-rezervasyon" live="polite">
        <T variant="heading" color={colors.success}>
          {tr.bookingStatus.confirmedTitle}
        </T>
        <T color={colors.success} selectable testID="rezervasyon-kodu">
          {tr.bookingStatus.confirmedCode(booking.providerReference)}
        </T>
      </Notice>
    );
  }
  const tone: Partial<Record<Booking['status'], 'info' | 'warning' | 'danger'>> = {
    PRICE_CHANGED: 'warning',
    PAYMENT_FAILED: 'danger',
    BOOKING_FAILED: 'danger',
    VOID_OR_REFUND_PENDING: 'warning',
    REFUNDED: 'warning',
    EXPIRED: 'warning',
    CANCELLED: 'warning',
    REQUIRES_MANUAL_REVIEW: 'warning',
  };
  const m = {
    tone: tone[booking.status] ?? 'info',
    text:
      afterCancellationText(booking) ??
      tr.bookingStatus.headline[booking.status] ??
      BOOKING_STATUS_LABEL[booking.status],
  };
  // Notice dizgeyi kendi rengiyle sarar; not eklenince aynı renk kuralı burada uygulanır.
  const textColor = {
    info: colors.ink,
    warning: colors.warningText,
    danger: colors.danger,
  }[m.tone];
  return (
    <Notice
      tone={m.tone}
      testID="rezervasyon-durum-mesaji"
      live={m.tone === 'danger' ? 'assertive' : 'polite'}
    >
      {note ? (
        <>
          <T color={textColor}>{m.text}</T>
          <T variant="small" color={textColor} testID="odeme-donus-notu">
            {note}
          </T>
        </>
      ) : (
        m.text
      )}
    </Notice>
  );
}

export function Timeline({ booking }: { booking: Booking }) {
  return (
    <View
      accessibilityRole="list"
      accessibilityLabel={tr.bookingStatus.timelineA11y}
      testID="zaman-cizelgesi"
    >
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

const s = themedStyles(() =>
  StyleSheet.create({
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
  }),
);
