import type { FlightResult } from '@firsatmeydani/api-client';
import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/client';
import { FlightCard } from '@/components/cards';
import { FlightFilterPanel } from '@/components/filters';
import { ResultDeck, useDeck, type ResultView } from '@/components/ResultDeck';
import { SearchMetaNotice } from '@/components/searchMeta';
import { EmptyState, ErrorState, SkeletonList } from '@/components/states';
import { Button, Screen, Segmented, T } from '@/components/ui';
import { cityOf } from '@/data/airports';
import {
  DEFAULT_FLIGHT_FILTERS,
  activeFlightFilterCount,
  applyFlightFilters,
  type FlightFilters,
} from '@/features/filters/filters';
import { flightRequestFromParams, type FlightParams } from '@/features/search/params';
import { tr } from '@/i18n/tr';
import { formatDay, formatLocalTime } from '@/lib/format';
import { useFavorites } from '@/state/hooks';
import type { Favorite } from '@/state/storage';
import { spacing } from '@/theme/tokens';

export default function FlightResultsScreen() {
  const params = useLocalSearchParams<FlightParams>();
  const router = useRouter();
  const req = useMemo(() => flightRequestFromParams(params), [params]);
  const fav = useFavorites();
  const [filters, setFilters] = useState<FlightFilters>(DEFAULT_FLIGHT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [view, setView] = useState<ResultView>('cards');
  const deck = useDeck();
  const q = useQuery({
    queryKey: ['searchFlights', req],
    queryFn: ({ signal }) => api.searchFlights(req, signal),
    staleTime: 60_000,
  });
  const results = useMemo(() => q.data?.results ?? [], [q.data]);
  const filtered = useMemo(() => applyFlightFilters(results, filters), [results, filters]);
  const p = req.passengers;
  const paxText = [
    tr.common.adults(p.adults),
    p.children ? tr.common.children(p.children) : '',
    p.infants ? tr.common.infants(p.infants) : '',
  ]
    .filter(Boolean)
    .join(', ');
  const open = (r: FlightResult) => router.push(`/teklif/${r.offerId}`);
  const toFavorite = (r: FlightResult): Favorite => ({
    offerId: r.offerId,
    productType: 'FLIGHT',
    title: `${cityOf(r.itinerary.origin)} → ${cityOf(r.itinerary.destination)}`,
    subtitle: [
      `${formatDay(r.itinerary.departureLocal)} ${formatLocalTime(r.itinerary.departureLocal)}`,
      r.fare.fareFamily,
      paxText,
    ].join(' · '),
    totalAtSave: r.price.total,
    savedAt: new Date().toISOString(),
  });
  const active = activeFlightFilterCount(filters);

  return (
    <Screen testID="ucus-sonuclari">
      <Stack.Screen options={{ title: `${req.origin} → ${req.destination}` }} />
      <T variant="title" accessibilityRole="header">
        {cityOf(req.origin)} → {cityOf(req.destination)}
      </T>
      <T>{[formatDay(req.departureDate), paxText, tr.common.oneWay].join(' · ')}</T>
      {q.data ? <SearchMetaNotice meta={q.data.meta} /> : null}
      {q.isLoading ? <SkeletonList label={tr.results.loadingFlights} /> : null}
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data && results.length === 0 ? (
        <EmptyState
          title={tr.results.noFlights}
          message={tr.results.noFlightsHint}
          action={{
            label: tr.common.changeSearch,
            onPress: () => (router.canGoBack() ? router.back() : router.replace('/')),
          }}
        />
      ) : null}
      {results.length > 0 ? (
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
            <FlightFilterPanel
              value={filters}
              onChange={setFilters}
              totals={results.map((r) => r.price.total.amountMinor)}
              resultCount={filtered.length}
            />
          ) : null}
          <T variant="small" accessibilityLiveRegion="polite">
            {tr.results.flightCount(filtered.length, results.length)}
          </T>
          {filtered.length === 0 ? (
            <EmptyState
              title={tr.results.noFilteredFlights}
              message={tr.results.noFilteredHint}
              action={{
                label: tr.filters.clear,
                onPress: () => setFilters(DEFAULT_FLIGHT_FILTERS),
              }}
            />
          ) : null}
          {filtered.length > 0 && view === 'cards' ? (
            <ResultDeck
              deck={deck}
              items={filtered}
              keyOf={(r) => r.offerId}
              toFavorite={toFavorite}
              onOpen={open}
              renderCard={(r, onPress) => <FlightCard result={r} onPress={onPress} />}
            />
          ) : null}
          {view === 'list' ? (
            <View style={{ gap: spacing.md }}>
              {filtered.map((r) => (
                <FlightCard
                  key={r.offerId}
                  result={r}
                  onPress={() => open(r)}
                  favorite={fav.isFavorite(r.offerId)}
                  onToggleFavorite={() => fav.toggle(toFavorite(r))}
                />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
