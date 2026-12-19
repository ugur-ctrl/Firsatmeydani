import type { FlightOfferDetail, HotelOfferDetail, OfferDetail, RepriceResponse } from '@firsatmeydani/api-client';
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
import { formatDay, formatDuration, formatLocalTime, formatMoney, formatVerifiedAgo } from '@/lib/format';
import { userMessage } from '@/lib/errors';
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
  return (
    <>
      <Card>
        <T variant="title" accessibilityRole="header">
          {cityOf(it.origin)} → {cityOf(it.destination)}
        </T>
        <T>
          {formatDay(it.departureLocal)} · {stopsText(it.stops)} · toplam {formatDuration(it.durationMinutes)}
        </T>
        {it.segments.map((s, i) => (
          <View key={`${s.flightNumber}-${i}`} style={{ gap: spacing.xxs, marginTop: spacing.sm }}>
            <T variant="bodyStrong">
              {formatLocalTime(s.departureLocal)} {s.origin} → {formatLocalTime(s.arrivalLocal)} {s.destination}
              {s.arrivalLocal.slice(0, 10) !== s.departureLocal.slice(0, 10) ? ' (+1 gün)' : ''}
            </T>
            <T variant="small" color={colors.inkMuted}>
              {s.carrierName} · {s.flightNumber} · {formatDuration(s.durationMinutes)} · saatler yerel
            </T>
            {i < it.segments.length - 1 ? (
              <Badge label={`Aktarma: ${cityOf(s.destination)} (${s.destination})`} tone="warning" />
            ) : null}
          </View>
        ))}
      </Card>
      <Card>
        <T variant="heading" accessibilityRole="header">
          Tarife ve koşullar
        </T>
        <T>
          {CABIN_LABEL[o.fare.cabin]} · {o.fare.fareFamily}
        </T>
        <T>{baggageText(o.fare)}</T>
        <T testID="iade-kosulu">{flightRefundText(o.fare)}</T>
        <T>{flightChangeText(o.fare)}</T>
        <T variant="small" color={colors.inkMuted}>
          Yolcular: {p.adults} yetişkin{p.children ? `, ${p.children} çocuk` : ''}
          {p.infants ? `, ${p.infants} bebek` : ''}
        </T>
      </Card>
    </>
  );
}

function HotelDetail({ d }: { d: HotelOfferDetail }) {
  const o = d.offer;
  return (
    <>
      <Card>
        <T variant="title" accessibilityRole="header">
          {d.hotel?.name ?? 'Otel'}
        </T>
        {d.hotel ? (
          <Row wrap>
            <Stars count={d.hotel.stars} />
            <T variant="small" color={colors.inkMuted}>
              {d.hotel.city}
            </T>
            {d.hotel.mock ? <Badge label="Kurgusal tesis (mock)" tone="mock" /> : null}
          </Row>
        ) : null}
        <T variant="bodyStrong">{o.room.name}</T>
        <T>
          {BOARD_LABELS[o.board]} · {formatDay(o.stay.checkIn, { short: true })} – {formatDay(o.stay.checkOut)} ·{' '}
          {o.stay.nights} gece · gecelik {formatMoney(o.nightly)}
        </T>
        <T variant="small" color={colors.inkMuted}>
          {o.occupancy.adults} yetişkin
          {o.occupancy.childAges.length ? `, ${o.occupancy.childAges.length} çocuk (${o.occupancy.childAges.join(', ')} yaş)` : ''}
        </T>
        {d.hotel?.amenities.length ? (
          <T variant="small">Olanaklar: {d.hotel.amenities.join(', ')}</T>
        ) : null}
      </Card>
      <Card>
        <T variant="heading" accessibilityRole="header">
          İptal koşulu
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
        Fiyat sağlayıcıda az önce teyit edildi; değişiklik yok.
      </Notice>
    );
  if (r.status === 'SOLD_OUT')
    return (
      <Notice tone="danger" testID="reprice-sonuc">
        Bu teklif için yer kalmadı. Lütfen başka bir seçenek seçin.
      </Notice>
    );
  return (
    <Notice tone="warning" testID="reprice-sonuc">
      <T color={colors.warningText} variant="bodyStrong">
        Fiyat değişti: {formatMoney(r.previousPrice)} → {r.currentPrice ? formatMoney(r.currentPrice) : '—'}
      </T>
      <T color={colors.warningText}>
        Devam ederseniz rezervasyon adımında yeni tutarı ayrıca onaylamanız istenecek.
      </T>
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

  if (q.isLoading) return <Screen><SkeletonList count={2} label="Teklif yükleniyor" /></Screen>;
  if (q.error || !q.data)
    return (
      <Screen>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
        <Button kind="secondary" label="Aramaya dön" onPress={() => router.replace('/')} />
      </Screen>
    );
  const d = q.data;
  const o = d.offer;
  const soldOut = reprice.data?.status === 'SOLD_OUT';
  const title =
    d.productType === 'FLIGHT'
      ? `${cityOf(d.offer.itinerary.origin)} → ${cityOf(d.offer.itinerary.destination)}`
      : (d.hotel?.name ?? 'Otel');
  const currentUnit = d.productType === 'FLIGHT' ? adultUnit(d.offer) : d.offer.nightly;

  return (
    <Screen testID="teklif-detayi">
      <Row style={{ justifyContent: 'space-between' }}>
        <Badge label={d.productType === 'FLIGHT' ? 'Uçuş teklifi' : 'Otel teklifi'} tone="info" />
        <FavoriteButton
          active={fav.isFavorite(o.offerId)}
          label="Teklifi"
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
          Bu fiyat 15 dakikadan eski veya süresi doldu. Devam etmeden önce fiyatı doğrulayın; rezervasyon
          adımında da sağlayıcıda yeniden teyit edilir.
        </Notice>
      ) : null}
      {d.productType === 'FLIGHT' ? <FlightDetail d={d} /> : <HotelDetail d={d} />}
      <Card>
        <T variant="heading" accessibilityRole="header">
          Fiyat
        </T>
        <DealBadge deal={o.deal} currentUnit={currentUnit} />
        <Divider />
        <PriceBreakdown price={o.price} />
        <ProviderLine provider={o.provider} lastVerifiedAt={o.lastVerifiedAt} />
        <Button
          kind="secondary"
          label="Fiyatı şimdi doğrula"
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
            Kurallar
          </T>
          {d.rules.lines.map((l) => (
            <T key={l}>• {l}</T>
          ))}
          <T variant="small" color={colors.inkMuted}>
            Kaynak: {d.rules.source === 'PROVIDER' ? 'sağlayıcı (mock)' : 'teklif verisinden türetildi (sağlayıcı kural metni sunmuyor)'}
          </T>
        </Card>
      ) : null}
      {o.alternatives.length ? (
        <Card>
          <T variant="heading" accessibilityRole="header">
            Aynı ürün, diğer sağlayıcılar
          </T>
          {o.alternatives.map((a) => (
            <T key={a.offerId} variant="small">
              {a.provider.name}
              {a.provider.mock ? ' (mock)' : ''}: {formatMoney(a.total)} · {formatVerifiedAgo(a.lastVerifiedAt)}
            </T>
          ))}
        </Card>
      ) : null}
      <Button
        label={d.productType === 'FLIGHT' ? 'Yolcu bilgilerine geç' : 'Konuk bilgilerine geç'}
        onPress={() => router.push(`/rezervasyon/bilgiler/${o.offerId}`)}
        disabled={soldOut}
        testID="devam-et"
      />
    </Screen>
  );
}
