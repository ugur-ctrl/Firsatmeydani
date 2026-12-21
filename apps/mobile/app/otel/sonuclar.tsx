import type { HotelGroup, RoomResult } from '@firsatmeydani/api-client';
import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/client';
import { HotelCard } from '@/components/cards';
import { HotelFilterPanel } from '@/components/filters';
import { ResultDeck, useDeck, type ResultView } from '@/components/ResultDeck';
import { SearchMetaNotice } from '@/components/searchMeta';
import { EmptyState, ErrorState, SkeletonList } from '@/components/states';
import { Button, Screen, Segmented, T } from '@/components/ui';
import { cityOf } from '@/data/airports';
import {
  BOARD_LABELS,
  DEFAULT_HOTEL_FILTERS,
  activeHotelFilterCount,
  applyHotelFilters,
  type HotelFilters,
} from '@/features/filters/filters';
import { hotelRequestFromParams, type HotelParams } from '@/features/search/params';
import { tr } from '@/i18n/tr';
import { daysBetween } from '@/lib/dates';
import { formatDayRange } from '@/lib/format';
import { useFavorites } from '@/state/hooks';
import type { Favorite } from '@/state/storage';
import { spacing } from '@/theme/tokens';

export default function HotelResultsScreen() {
  const params = useLocalSearchParams<HotelParams>();
  const router = useRouter();
  const req = useMemo(() => hotelRequestFromParams(params), [params]);
  const fav = useFavorites();
  const [filters, setFilters] = useState<HotelFilters>(DEFAULT_HOTEL_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [view, setView] = useState<ResultView>('cards');
  const deck = useDeck();
  const q = useQuery({
    queryKey: ['searchHotels', req],
    queryFn: ({ signal }) => api.searchHotels(req, signal),
    staleTime: 60_000,
  });
  const groups = useMemo(() => q.data?.hotels ?? [], [q.data]);
  const filtered = useMemo(() => applyHotelFilters(groups, filters), [groups, filters]);
  const nights = daysBetween(req.checkIn, req.checkOut);
  const kids = req.occupancy.childAges ?? [];
  const open = (o: RoomResult) => router.push(`/teklif/${o.offerId}`);
  const toFavorite = (g: HotelGroup, o: RoomResult): Favorite => ({
    offerId: o.offerId,
    productType: 'HOTEL',
    title: g.hotel.name,
    subtitle: [
      o.room.name,
      BOARD_LABELS[o.board],
      formatDayRange(o.stay.checkIn, o.stay.checkOut, { short: true }),
    ].join(' · '),
    totalAtSave: o.price.total,
    savedAt: new Date().toISOString(),
  });
  const active = activeHotelFilterCount(filters);
  const title = tr.results.hotelsTitle(cityOf(req.regionCode));
  return (
    <Screen testID="otel-sonuclari">
      <Stack.Screen options={{ title }} />
      <T variant="title" accessibilityRole="header">
        {title}
      </T>
      <T>
        {[
          formatDayRange(req.checkIn, req.checkOut, { weekday: true }),
          tr.common.nights(nights),
          tr.common.adults(req.occupancy.adults) +
            (kids.length ? tr.results.childAgesText(kids) : ''),
        ].join(' · ')}
      </T>
      {q.data ? <SearchMetaNotice meta={q.data.meta} /> : null}
      {q.isLoading ? <SkeletonList label={tr.results.loadingHotels} /> : null}
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data && groups.length === 0 ? (
        <EmptyState
          title={tr.results.noHotels}
          message={tr.results.noHotelsHint}
          action={{
            label: tr.common.changeSearch,
            onPress: () => (router.canGoBack() ? router.back() : router.replace('/')),
          }}
        />
      ) : null}
      {groups.length > 0 ? (
        <>
          <Segmented
            label={tr.deck.viewLabel}
            value={view}
            onChange={setView}
            options={[
              { value: 'cards', label: tr.deck.cards },
              { value: 'list', label: tr.deck.list },
            ]}
          />
          <Button
            kind="secondary"
            label={tr.results.filtersButton(showFilters, active)}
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
            {tr.results.hotelCount(filtered.length, groups.length)}
          </T>
          {filtered.length === 0 ? (
            <EmptyState
              title={tr.results.noFilteredRooms}
              message={tr.results.noFilteredHint}
              action={{ label: tr.filters.clear, onPress: () => setFilters(DEFAULT_HOTEL_FILTERS) }}
            />
          ) : null}
          {filtered.length > 0 && view === 'cards' ? (
            <ResultDeck
              deck={deck}
              items={filtered}
              keyOf={(g) => g.hotel.id}
              toFavorite={(g) => toFavorite(g, g.offers[0]!)}
              onOpen={(g) => open(g.offers[0]!)}
              renderCard={(g, onPress) => (
                <HotelCard group={g} onPressOffer={onPress} firstRoomOnly />
              )}
            />
          ) : null}
          {view === 'list' ? (
            <View style={{ gap: spacing.md }}>
              {filtered.map((g) => (
                <HotelCard
                  key={g.hotel.id}
                  group={g}
                  onPressOffer={open}
                  isFavorite={fav.isFavorite}
                  onToggleFavorite={(o) => fav.toggle(toFavorite(g, o))}
                />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
