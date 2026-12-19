import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/client';
import { HotelCard } from '@/components/cards';
import { HotelFilterPanel } from '@/components/filters';
import { SearchMetaNotice } from '@/components/searchMeta';
import { EmptyState, ErrorState, SkeletonList } from '@/components/states';
import { Button, Screen, T } from '@/components/ui';
import { cityOf } from '@/data/airports';
import {
  BOARD_LABELS,
  DEFAULT_HOTEL_FILTERS,
  activeHotelFilterCount,
  applyHotelFilters,
  type HotelFilters,
} from '@/features/filters/filters';
import { hotelRequestFromParams, type HotelParams } from '@/features/search/params';
import { daysBetween } from '@/lib/dates';
import { formatDay } from '@/lib/format';
import { useFavorites } from '@/state/hooks';
import { spacing } from '@/theme/tokens';

export default function HotelResultsScreen() {
  const params = useLocalSearchParams<HotelParams>();
  const router = useRouter();
  const req = useMemo(() => hotelRequestFromParams(params), [params]);
  const fav = useFavorites();
  const [filters, setFilters] = useState<HotelFilters>(DEFAULT_HOTEL_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const q = useQuery({
    queryKey: ['searchHotels', req],
    queryFn: ({ signal }) => api.searchHotels(req, signal),
    staleTime: 60_000,
  });
  const groups = q.data?.hotels ?? [];
  const filtered = useMemo(() => applyHotelFilters(groups, filters), [groups, filters]);
  const nights = daysBetween(req.checkIn, req.checkOut);
  const kids = req.occupancy.childAges ?? [];
  const active = activeHotelFilterCount(filters);
  return (
    <Screen testID="otel-sonuclari">
      <Stack.Screen options={{ title: `${cityOf(req.regionCode)} otelleri` }} />
      <T variant="title" accessibilityRole="header">
        {cityOf(req.regionCode)} otelleri
      </T>
      <T>
        {formatDay(req.checkIn, { short: true })} – {formatDay(req.checkOut)} · {nights} gece ·{' '}
        {req.occupancy.adults} yetişkin{kids.length ? `, ${kids.length} çocuk (${kids.join(', ')} yaş)` : ''}
      </T>
      {q.data ? <SearchMetaNotice meta={q.data.meta} /> : null}
      {q.isLoading ? <SkeletonList label="Oteller aranıyor" /> : null}
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data && groups.length === 0 ? (
        <EmptyState
          title="Bu tarihlerde müsait oda bulunamadı"
          message="Farklı tarih veya konaklayan sayısı deneyebilirsiniz."
          action={{ label: 'Aramayı değiştir', onPress: () => router.back() }}
        />
      ) : null}
      {groups.length > 0 ? (
        <>
          <Button
            kind="secondary"
            label={`${showFilters ? 'Filtreleri gizle' : 'Filtreler'}${active ? ` (${active})` : ''}`}
            onPress={() => setShowFilters(!showFilters)}
            testID="filtre-ac"
          />
          {showFilters ? (
            <HotelFilterPanel
              value={filters}
              onChange={setFilters}
              totals={groups.flatMap((g) => g.offers.map((o) => o.price.total.amountMinor))}
              resultCount={filtered.length}
            />
          ) : null}
          <T variant="small" accessibilityLiveRegion="polite">
            {filtered.length} / {groups.length} tesis gösteriliyor · fiyatlar konaklamanın toplamıdır
          </T>
          {filtered.length === 0 ? (
            <EmptyState
              title="Filtrelere uyan oda yok"
              message="Bazı filtreleri kaldırmayı deneyin."
              action={{ label: 'Filtreleri temizle', onPress: () => setFilters(DEFAULT_HOTEL_FILTERS) }}
            />
          ) : null}
          <View style={{ gap: spacing.md }}>
            {filtered.map((g) => (
              <HotelCard
                key={g.hotel.id}
                group={g}
                onPressOffer={(o) => router.push(`/teklif/${o.offerId}`)}
                isFavorite={fav.isFavorite}
                onToggleFavorite={(o) =>
                  fav.toggle({
                    offerId: o.offerId,
                    productType: 'HOTEL',
                    title: g.hotel.name,
                    subtitle: `${o.room.name} · ${BOARD_LABELS[o.board]} · ${formatDay(o.stay.checkIn, { short: true })} – ${formatDay(o.stay.checkOut, { short: true })}`,
                    totalAtSave: o.price.total,
                    savedAt: new Date().toISOString(),
                  })
                }
              />
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}
