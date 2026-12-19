import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/client';
import { FlightCard } from '@/components/cards';
import { FlightFilterPanel } from '@/components/filters';
import { SearchMetaNotice } from '@/components/searchMeta';
import { EmptyState, ErrorState, SkeletonList } from '@/components/states';
import { Button, Screen, T } from '@/components/ui';
import { cityOf } from '@/data/airports';
import {
  DEFAULT_FLIGHT_FILTERS,
  activeFlightFilterCount,
  applyFlightFilters,
  type FlightFilters,
} from '@/features/filters/filters';
import { flightRequestFromParams, type FlightParams } from '@/features/search/params';
import { formatDay, formatLocalTime } from '@/lib/format';
import { useFavorites } from '@/state/hooks';
import { spacing } from '@/theme/tokens';

export default function FlightResultsScreen() {
  const params = useLocalSearchParams<FlightParams>();
  const router = useRouter();
  const req = useMemo(() => flightRequestFromParams(params), [params]);
  const fav = useFavorites();
  const [filters, setFilters] = useState<FlightFilters>(DEFAULT_FLIGHT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const q = useQuery({
    queryKey: ['searchFlights', req],
    queryFn: ({ signal }) => api.searchFlights(req, signal),
    staleTime: 60_000,
  });
  const results = q.data?.results ?? [];
  const filtered = useMemo(() => applyFlightFilters(results, filters), [results, filters]);
  const p = req.passengers;
  const paxText = [`${p.adults} yetişkin`, p.children ? `${p.children} çocuk` : '', p.infants ? `${p.infants} bebek` : '']
    .filter(Boolean)
    .join(', ');
  const active = activeFlightFilterCount(filters);

  return (
    <Screen testID="ucus-sonuclari">
      <Stack.Screen options={{ title: `${req.origin} → ${req.destination}` }} />
      <T variant="title" accessibilityRole="header">
        {cityOf(req.origin)} → {cityOf(req.destination)}
      </T>
      <T>
        {formatDay(req.departureDate)} · {paxText} · tek yön
      </T>
      {q.data ? <SearchMetaNotice meta={q.data.meta} /> : null}
      {q.isLoading ? <SkeletonList label="Uçuşlar aranıyor" /> : null}
      {q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : null}
      {q.data && results.length === 0 ? (
        <EmptyState
          title="Bu tarihte uçuş bulunamadı"
          message="Farklı bir tarih veya havalimanı deneyebilirsiniz."
          action={{ label: 'Aramayı değiştir', onPress: () => router.back() }}
        />
      ) : null}
      {results.length > 0 ? (
        <>
          <Button
            kind="secondary"
            label={`${showFilters ? 'Filtreleri gizle' : 'Filtreler'}${active ? ` (${active})` : ''}`}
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
            {filtered.length} / {results.length} uçuş gösteriliyor · en düşük toplam fiyata göre
          </T>
          {filtered.length === 0 ? (
            <EmptyState
              title="Filtrelere uyan uçuş yok"
              message="Bazı filtreleri kaldırmayı deneyin."
              action={{ label: 'Filtreleri temizle', onPress: () => setFilters(DEFAULT_FLIGHT_FILTERS) }}
            />
          ) : null}
          <View style={{ gap: spacing.md }}>
            {filtered.map((r) => (
              <FlightCard
                key={r.offerId}
                result={r}
                onPress={() => router.push(`/teklif/${r.offerId}`)}
                favorite={fav.isFavorite(r.offerId)}
                onToggleFavorite={() =>
                  fav.toggle({
                    offerId: r.offerId,
                    productType: 'FLIGHT',
                    title: `${cityOf(r.itinerary.origin)} → ${cityOf(r.itinerary.destination)}`,
                    subtitle: `${formatDay(r.itinerary.departureLocal)} ${formatLocalTime(r.itinerary.departureLocal)} · ${r.fare.fareFamily} · ${paxText}`,
                    totalAtSave: r.price.total,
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
