import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Brand, ModeNotice } from '@/components/brand';
import { Button, Card, Row, Screen, Segmented, T } from '@/components/ui';
import { cityOf } from '@/data/airports';
import { flightParams, hotelParams } from '@/features/search/params';
import { FlightSearchForm, HotelSearchForm } from '@/features/search/SearchForms';
import { tr } from '@/i18n/tr';
import { todayTR } from '@/lib/dates';
import { formatDay } from '@/lib/format';
import { useRecentSearches } from '@/state/hooks';
import { recentSearchKey, type RecentSearch } from '@/state/storage';
import { colors, spacing } from '@/theme/tokens';

function describe(r: RecentSearch): string {
  if (r.kind === 'flight') {
    const pax = r.adults + r.children + r.infants;
    return `${cityOf(r.origin)} → ${cityOf(r.destination)} · ${formatDay(r.date, { short: true })} · ${tr.common.passengers(pax)}`;
  }
  const guests = r.adults + r.childAges.length;
  return `${tr.search.recentHotel(cityOf(r.region))} · ${formatDay(r.checkIn, { short: true })} – ${formatDay(r.checkOut, { short: true })} · ${tr.common.people(guests)}`;
}

export default function SearchScreen() {
  const [mode, setMode] = useState<'flight' | 'hotel'>('flight');
  const recent = useRecentSearches();
  const router = useRouter();
  const today = todayTR();
  return (
    <Screen testID="arama-ekrani">
      <Brand />
      <ModeNotice />
      <Segmented
        label={tr.search.typeLabel}
        value={mode}
        onChange={setMode}
        options={[
          { value: 'flight', label: tr.common.flight },
          { value: 'hotel', label: tr.common.hotel },
        ]}
      />
      {mode === 'flight' ? <FlightSearchForm /> : <HotelSearchForm />}
      <Card>
        <Row style={{ justifyContent: 'space-between' }} wrap>
          <T variant="heading" accessibilityRole="header">
            {tr.search.recentTitle}
          </T>
          {recent.list.length ? (
            <Button kind="ghost" label={tr.common.clear} onPress={recent.clear} />
          ) : null}
        </Row>
        {recent.list.length === 0 ? (
          <T color={colors.inkMuted} testID="son-arama-bos">
            {tr.search.recentEmpty}
          </T>
        ) : (
          <View style={{ gap: spacing.xs }}>
            {recent.list.map((r) => {
              const start = r.kind === 'flight' ? r.date : r.checkIn;
              const expired = start < today;
              return (
                <Button
                  key={recentSearchKey(r)}
                  kind="secondary"
                  label={expired ? tr.search.recentExpired(describe(r)) : describe(r)}
                  disabled={expired}
                  onPress={() =>
                    r.kind === 'flight'
                      ? router.push({ pathname: '/ucus/sonuclar', params: flightParams(r) })
                      : router.push({ pathname: '/otel/sonuclar', params: hotelParams(r) })
                  }
                />
              );
            })}
          </View>
        )}
      </Card>
    </Screen>
  );
}
