import type { FlightResult, HotelGroup, Money, RoomResult } from '@firsatmeydani/api-client';
import { Pressable, StyleSheet, View } from 'react-native';
import { cityOf } from '@/data/airports';
import { BOARD_LABELS } from '@/features/filters/filters';
import { formatDuration, formatLocalTime, formatMoney } from '@/lib/format';
import {
  baggageText,
  flightChangeText,
  flightRefundText,
  hotelCancellationText,
  stopsText,
} from '@/lib/terms';
import { MIN_TOUCH, colors, radius, spacing } from '@/theme/tokens';
import { DealBadge, PriceBreakdown, ProviderLine } from './offer';
import { Badge, Card, Row, T } from './ui';

export function adultUnit(r: FlightResult): Money | null {
  return r.price.perPassenger.find((p) => p.type === 'ADT')?.unitTotal ?? null;
}

export function FavoriteButton({
  active,
  onPress,
  label,
}: {
  active: boolean;
  onPress: () => void;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={active ? `${label} favorilerden çıkar` : `${label} favorilere ekle`}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={s.fav}
      hitSlop={4}
    >
      <T variant="title" color={active ? colors.danger : colors.inkMuted}>
        {active ? '♥' : '♡'}
      </T>
    </Pressable>
  );
}

export function FlightCard({
  result,
  onPress,
  favorite,
  onToggleFavorite,
  now,
}: {
  result: FlightResult;
  onPress: () => void;
  favorite?: boolean;
  onToggleFavorite?: () => void;
  now?: Date;
}) {
  const it = result.itinerary;
  const carriers = [...new Set(it.segments.map((sg) => sg.carrierName))].join(', ');
  const via = it.segments.slice(0, -1).map((sg) => sg.destination);
  const title = `${cityOf(it.origin)} → ${cityOf(it.destination)}, ${formatLocalTime(it.departureLocal)}–${formatLocalTime(it.arrivalLocal)}`;
  return (
    <Card>
      <Row style={{ alignItems: 'flex-start' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}, ${stopsText(it.stops)}, toplam ${formatMoney(result.price.total)}. Ayrıntılar`}
          onPress={onPress}
          style={s.flex}
          testID={`ucus-${result.offerId}`}
        >
          <Row wrap style={{ justifyContent: 'space-between' }}>
            <T variant="title">
              {formatLocalTime(it.departureLocal)} → {formatLocalTime(it.arrivalLocal)}
            </T>
            <T color={colors.inkMuted}>{formatDuration(it.durationMinutes)}</T>
          </Row>
          <T>
            {it.origin} → {it.destination} · {stopsText(it.stops)}
            {via.length ? ` (${via.join(', ')})` : ''}
          </T>
          <T variant="small" color={colors.inkMuted}>
            {carriers} · {result.fare.fareFamily}
          </T>
          <T variant="small">{baggageText(result.fare)}</T>
          <T variant="small">
            {flightRefundText(result.fare)} · {flightChangeText(result.fare)}
          </T>
        </Pressable>
        {onToggleFavorite ? (
          <FavoriteButton active={!!favorite} onPress={onToggleFavorite} label="Uçuşu" />
        ) : null}
      </Row>
      <DealBadge deal={result.deal} currentUnit={adultUnit(result)} compact />
      <PriceBreakdown price={result.price} compact testID={`fiyat-${result.offerId}`} />
      <ProviderLine provider={result.provider} lastVerifiedAt={result.lastVerifiedAt} now={now} />
      {result.seatsLeft !== null && result.seatsLeft <= 3 ? (
        <Badge label={`Bu fiyattan son ${result.seatsLeft} koltuk (sağlayıcı bildirimi)`} tone="warning" />
      ) : null}
    </Card>
  );
}

export function RoomOfferRow({
  offer,
  onPress,
  now,
}: {
  offer: RoomResult;
  onPress: () => void;
  now?: Date;
}) {
  return (
    <View style={s.room}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${offer.room.name}, ${BOARD_LABELS[offer.board]}, toplam ${formatMoney(offer.price.total)}. Ayrıntılar`}
        onPress={onPress}
        testID={`oda-${offer.offerId}`}
        style={{ gap: spacing.xs }}
      >
        <T variant="bodyStrong">{offer.room.name}</T>
        <T variant="small">
          {BOARD_LABELS[offer.board]} · {offer.stay.nights} gece · gecelik{' '}
          {formatMoney(offer.nightly)}
        </T>
        <T variant="small">{hotelCancellationText(offer.cancellation)}</T>
      </Pressable>
      <DealBadge deal={offer.deal} currentUnit={offer.nightly} compact />
      <PriceBreakdown price={offer.price} compact testID={`fiyat-${offer.offerId}`} />
      <ProviderLine provider={offer.provider} lastVerifiedAt={offer.lastVerifiedAt} now={now} />
    </View>
  );
}

export function Stars({ count }: { count: number }) {
  return (
    <T accessibilityLabel={`${count} yıldızlı`} color={colors.warningText}>
      {'★'.repeat(count)}
      <T color={colors.border}>{'★'.repeat(5 - count)}</T>
    </T>
  );
}

export function HotelCard({
  group,
  onPressOffer,
  isFavorite,
  onToggleFavorite,
  now,
}: {
  group: HotelGroup;
  onPressOffer: (offer: RoomResult) => void;
  isFavorite?: (offerId: string) => boolean;
  onToggleFavorite?: (offer: RoomResult) => void;
  now?: Date;
}) {
  const h = group.hotel;
  const first = group.offers[0]!;
  return (
    <Card>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={s.flex}>
          <T variant="heading" accessibilityRole="header">
            {h.name}
          </T>
          <Row wrap>
            <Stars count={h.stars} />
            <T variant="small" color={colors.inkMuted}>
              {h.city}
            </T>
            {h.mock ? <Badge label="Kurgusal tesis (mock)" tone="mock" /> : null}
          </Row>
          <T variant="small" color={colors.inkMuted}>
            En uygun: {formatMoney(group.cheapestTotal)} (toplam, vergiler dahil)
          </T>
        </View>
        {onToggleFavorite ? (
          <FavoriteButton
            active={!!isFavorite?.(first.offerId)}
            onPress={() => onToggleFavorite(first)}
            label="En uygun odayı"
          />
        ) : null}
      </Row>
      {group.offers.map((o) => (
        <RoomOfferRow key={o.offerId} offer={o} onPress={() => onPressOffer(o)} now={now} />
      ))}
    </Card>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: spacing.xs },
  fav: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  room: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
});
