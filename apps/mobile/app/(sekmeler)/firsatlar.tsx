import type { DealItem } from '@firsatmeydani/api-client';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '@/api/client';
import { DealBadge } from '@/components/offer';
import { EmptyState, ErrorState, SkeletonList } from '@/components/states';
import { Badge, Card, Chip, focusRing, Row, Screen, T } from '@/components/ui';
import { BOARD_LABELS } from '@/features/filters/filters';
import { tr } from '@/i18n/tr';
import {
  formatDay,
  formatDayRange,
  formatLocalTime,
  formatMoney,
  formatVerifiedAgo,
} from '@/lib/format';
import { colors, spacing } from '@/theme/tokens';

function DealCard({ deal, onPress }: { deal: DealItem; onPress: () => void }) {
  const s = deal.summary;
  const detail =
    deal.productType === 'FLIGHT'
      ? [
          // Güzergâh başlıkta yazıyor (FG-16); alt satır yalnız tarih, saat, havayolu ve tarife.
          s.departureLocal
            ? `${formatDay(s.departureLocal)} ${formatLocalTime(s.departureLocal)}`
            : '',
          `${s.carrierName ?? ''}${s.fareFamily ? ` (${s.fareFamily})` : ''}`,
        ]
      : [
          s.hotelName && s.hotelName !== s.title ? s.hotelName : '',
          s.city ?? '',
          s.checkIn && s.checkOut ? formatDayRange(s.checkIn, s.checkOut, { short: true }) : '',
          s.board ? BOARD_LABELS[s.board] : '',
        ];
  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr.deal.cardA11y(s.title, formatMoney(deal.price))}
        onPress={onPress}
        style={(st) => [{ gap: spacing.xs }, focusRing(st)]}
        testID={`firsat-${deal.dealId}`}
      >
        <Badge
          label={deal.productType === 'FLIGHT' ? tr.common.flight : tr.common.hotel}
          tone="info"
        />
        <T variant="heading">{s.title}</T>
        <T variant="small">{detail.filter(Boolean).join(' · ')}</T>
      </Pressable>
      <DealBadge
        deal={{ verifiedDeal: deal.verifiedDeal, reference: deal.reference }}
        currentUnit={deal.unitPrice}
      />
      <T variant="price">{formatMoney(deal.price)}</T>
      <T variant="small" color={colors.inkMuted}>
        {tr.deal.cardNote}
      </T>
      <Row wrap>
        <T variant="small" color={colors.inkMuted}>
          {tr.common.providerLabel(s.provider?.name ?? tr.common.mockProvider)}
        </T>
        <Badge label={tr.common.mockProvider} tone="mock" />
        <T variant="small" color={colors.inkMuted}>
          {tr.common.priceVerified(formatVerifiedAgo(deal.verifiedAt))}
        </T>
      </Row>
    </Card>
  );
}

export default function DealsScreen() {
  const router = useRouter();
  const [type, setType] = useState<'FLIGHT' | 'HOTEL' | undefined>(undefined);
  const q = useQuery({
    queryKey: ['deals', type],
    queryFn: () => api.listDeals({ type, limit: 30 }),
    refetchInterval: 60_000,
  });
  return (
    <Screen testID="firsat-vitrini">
      <T>{tr.deal.showcaseIntro}</T>
      <Row wrap>
        <Chip
          label={tr.common.all}
          selected={type === undefined}
          onPress={() => setType(undefined)}
        />
        <Chip
          label={tr.common.flight}
          selected={type === 'FLIGHT'}
          onPress={() => setType('FLIGHT')}
        />
        <Chip
          label={tr.common.hotel}
          selected={type === 'HOTEL'}
          onPress={() => setType('HOTEL')}
        />
      </Row>
      {q.isLoading ? <SkeletonList label={tr.deal.loading} /> : null}
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data && q.data.deals.length === 0 ? (
        <EmptyState
          title={tr.deal.empty}
          message={tr.deal.emptyHint}
          action={{ label: tr.common.doSearch, onPress: () => router.push('/') }}
        />
      ) : null}
      <View style={{ gap: spacing.md }}>
        {q.data?.deals.map((d) => (
          <DealCard key={d.dealId} deal={d} onPress={() => router.push(`/teklif/${d.offerId}`)} />
        ))}
      </View>
      {q.data ? (
        <T variant="small" color={colors.inkMuted}>
          {q.data.meta.notice}
        </T>
      ) : null}
    </Screen>
  );
}
