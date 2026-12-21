import type {
  FlightOfferDetail,
  HotelOfferDetail,
  OfferDetail,
  RepriceResponse,
} from '@firsatmeydani/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { api } from '@/api/client';
import { FavoriteButton, Stars, adultUnit } from '@/components/cards';
import { DealBadge, PriceBreakdown, ProviderLine } from '@/components/offer';
import { ErrorState, SkeletonList } from '@/components/states';
import { Badge, Button, Card, Divider, Notice, Row, Screen, T } from '@/components/ui';
import { cityOf } from '@/data/airports';
import { BOARD_LABELS } from '@/features/filters/filters';
import { tr } from '@/i18n/tr';
import { userMessage } from '@/lib/errors';
import {
  formatDay,
  formatDayRange,
  formatDuration,
  formatLocalTime,
  formatMoney,
  formatVerifiedAgo,
} from '@/lib/format';
import {
  CABIN_LABEL,
  baggageText,
  flightChangeText,
  flightRefundText,
  hotelCancellationText,
  stopsText,
} from '@/lib/terms';
import { useFavorites } from '@/state/hooks';
import { colors, spacing } from '@/theme/tokens';

function FlightDetail({ d }: { d: FlightOfferDetail }) {
  const o = d.offer;
  const it = o.itinerary;
  const p = o.passengers;
  const pax = [
    tr.common.adults(p.adults),
    p.children ? tr.common.children(p.children) : '',
    p.infants ? tr.common.infants(p.infants) : '',
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <>
      <Card>
        <T variant="title" accessibilityRole="header">
          {cityOf(it.origin)} → {cityOf(it.destination)}
        </T>
        <T>
          {tr.offer.itinerary(
            formatDay(it.departureLocal),
            stopsText(it.stops),
            formatDuration(it.durationMinutes),
          )}
        </T>
        {it.segments.map((s, i) => (
          <View key={`${s.flightNumber}-${i}`} style={{ gap: spacing.xxs, marginTop: spacing.sm }}>
            <T variant="bodyStrong">
              {formatLocalTime(s.departureLocal)} {s.origin} → {formatLocalTime(s.arrivalLocal)}{' '}
              {s.destination}
              {s.arrivalLocal.slice(0, 10) !== s.departureLocal.slice(0, 10)
                ? tr.offer.nextDay
                : ''}
            </T>
            <T variant="small" color={colors.inkMuted}>
              {tr.offer.segmentLine(
                s.carrierName,
                s.flightNumber,
                formatDuration(s.durationMinutes),
              )}
            </T>
            {i < it.segments.length - 1 ? (
              <Badge
                label={tr.offer.connection(cityOf(s.destination), s.destination)}
                tone="warning"
              />
            ) : null}
          </View>
        ))}
      </Card>
      <Card>
        <T variant="heading" accessibilityRole="header">
          {tr.offer.fareTitle}
        </T>
        <T>
          {CABIN_LABEL[o.fare.cabin]} · {o.fare.fareFamily}
        </T>
        <T>{baggageText(o.fare)}</T>
        <T testID="iade-kosulu">{flightRefundText(o.fare)}</T>
        <T>{flightChangeText(o.fare)}</T>
        <T variant="small" color={colors.inkMuted}>
          {tr.offer.passengersLine(pax)}
        </T>
      </Card>
    </>
  );
}

function HotelDetail({ d }: { d: HotelOfferDetail }) {
  const o = d.offer;
  const kids = o.occupancy.childAges;
  return (
    <>
      <Card>
        <T variant="title" accessibilityRole="header">
          {d.hotel?.name ?? tr.offer.hotelFallback}
        </T>
        {d.hotel ? (
          <Row wrap>
            <Stars count={d.hotel.stars} />
            <T variant="small" color={colors.inkMuted}>
              {d.hotel.city}
            </T>
            {d.hotel.mock ? <Badge label={tr.common.mockHotel} tone="mock" /> : null}
          </Row>
        ) : null}
        <T variant="bodyStrong">{o.room.name}</T>
        <T>
          {[
            BOARD_LABELS[o.board],
            formatDayRange(o.stay.checkIn, o.stay.checkOut, { weekday: true }),
            tr.offer.stayLine(o.stay.nights, formatMoney(o.nightly)),
          ].join(' · ')}
        </T>
        <T variant="small" color={colors.inkMuted}>
          {tr.common.adults(o.occupancy.adults)}
          {kids.length ? tr.results.childAgesText(kids) : ''}
        </T>
        {d.hotel?.amenities.length ? (
          <T variant="small">{tr.offer.amenities(d.hotel.amenities.join(', '))}</T>
        ) : null}
      </Card>
      <Card>
        <T variant="heading" accessibilityRole="header">
          {tr.offer.cancellationTitle}
        </T>
        <T testID="iade-kosulu">{hotelCancellationText(o.cancellation)}</T>
      </Card>
    </>
  );
}

function RepriceResult({ r }: { r: RepriceResponse }) {
  if (r.status === 'CONFIRMED')
    return (
      <Notice tone="success" testID="reprice-sonuc">
        {tr.offer.repriceConfirmed}
      </Notice>
    );
  if (r.status === 'SOLD_OUT')
    return (
      <Notice tone="danger" testID="reprice-sonuc">
        {tr.offer.repriceSoldOut}
      </Notice>
    );
  return (
    <Notice tone="warning" testID="reprice-sonuc">
      <T color={colors.warningText} variant="bodyStrong">
        {tr.offer.repriceChanged(
          formatMoney(r.previousPrice),
          r.currentPrice ? formatMoney(r.currentPrice) : '—',
        )}
      </T>
      <T color={colors.warningText}>{tr.offer.repriceChangedHint}</T>
    </Notice>
  );
}

export default function OfferScreen() {
  const { offerId } = useLocalSearchParams<{ offerId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const fav = useFavorites();
  const q = useQuery({ queryKey: ['offer', offerId], queryFn: () => api.getOffer(offerId) });
  const reprice = useMutation({
    mutationFn: () => api.repriceOffer(offerId),
    onSuccess: (r) => {
      if (r.offer) qc.setQueryData<OfferDetail>(['offer', offerId], r.offer);
    },
  });

  if (q.isLoading)
    return (
      <Screen>
        <SkeletonList count={2} label={tr.offer.loading} />
      </Screen>
    );
  if (q.error || !q.data)
    return (
      <Screen>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
        <Button
          kind="secondary"
          label={tr.common.backToSearch}
          onPress={() => router.replace('/')}
        />
      </Screen>
    );
  const d = q.data;
  const o = d.offer;
  const soldOut = reprice.data?.status === 'SOLD_OUT';
  const title =
    d.productType === 'FLIGHT'
      ? `${cityOf(d.offer.itinerary.origin)} → ${cityOf(d.offer.itinerary.destination)}`
      : (d.hotel?.name ?? tr.offer.hotelFallback);
  const currentUnit = d.productType === 'FLIGHT' ? adultUnit(d.offer) : d.offer.nightly;

  return (
    <Screen testID="teklif-detayi">
      <Row style={{ justifyContent: 'space-between' }}>
        <Badge
          label={d.productType === 'FLIGHT' ? tr.offer.flightBadge : tr.offer.hotelBadge}
          tone="info"
        />
        <FavoriteButton
          active={fav.isFavorite(o.offerId)}
          label={tr.favorites.offerWhat}
          onPress={() =>
            fav.toggle({
              offerId: o.offerId,
              productType: d.productType,
              title,
              subtitle:
                d.productType === 'FLIGHT'
                  ? `${formatDay(d.offer.itinerary.departureLocal)} ${formatLocalTime(d.offer.itinerary.departureLocal)} · ${d.offer.fare.fareFamily}`
                  : `${d.offer.room.name} · ${BOARD_LABELS[d.offer.board]}`,
              totalAtSave: o.price.total,
              savedAt: new Date().toISOString(),
            })
          }
        />
      </Row>
      {d.stale ? (
        <Notice tone="warning" testID="stale-uyari">
          {tr.offer.stale}
        </Notice>
      ) : null}
      {d.productType === 'FLIGHT' ? <FlightDetail d={d} /> : <HotelDetail d={d} />}
      <Card>
        <T variant="heading" accessibilityRole="header">
          {tr.offer.priceTitle}
        </T>
        <DealBadge deal={o.deal} currentUnit={currentUnit} />
        <Divider />
        <PriceBreakdown price={o.price} />
        <ProviderLine provider={o.provider} lastVerifiedAt={o.lastVerifiedAt} />
        <Button
          kind="secondary"
          label={tr.offer.verifyNow}
          onPress={() => reprice.mutate()}
          loading={reprice.isPending}
          testID="fiyat-dogrula"
        />
        {reprice.data ? <RepriceResult r={reprice.data} /> : null}
        {reprice.error ? <Notice tone="danger">{userMessage(reprice.error)}</Notice> : null}
      </Card>
      {d.rules ? (
        <Card>
          <T variant="heading" accessibilityRole="header">
            {tr.offer.rulesTitle}
          </T>
          {d.rules.lines.map((l) => (
            <T key={l}>• {l}</T>
          ))}
          <T variant="small" color={colors.inkMuted}>
            {d.rules.source === 'PROVIDER'
              ? tr.offer.rulesSourceProvider
              : tr.offer.rulesSourceCanonical}
          </T>
        </Card>
      ) : null}
      {o.alternatives.length ? (
        <Card>
          <T variant="heading" accessibilityRole="header">
            {tr.offer.alternativesTitle}
          </T>
          {o.alternatives.map((a) => (
            <T key={a.offerId} variant="small">
              {tr.offer.alternative(
                a.provider.name,
                a.provider.mock,
                formatMoney(a.total),
                formatVerifiedAgo(a.lastVerifiedAt),
              )}
            </T>
          ))}
        </Card>
      ) : null}
      <Button
        label={d.productType === 'FLIGHT' ? tr.offer.continueFlight : tr.offer.continueHotel}
        onPress={() => router.push(`/rezervasyon/bilgiler/${o.offerId}`)}
        disabled={soldOut}
        testID="devam-et"
      />
    </Screen>
  );
}
