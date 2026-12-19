import type { Board } from '@firsatmeydani/api-client';
import { View } from 'react-native';
import {
  BOARD_LABELS,
  CANCELLATION_OPTIONS,
  DEPARTURE_BANDS,
  activeFlightFilterCount,
  activeHotelFilterCount,
  priceThresholds,
  toggle,
  type FlightFilters,
  type HotelFilters,
} from '@/features/filters/filters';
import { formatMoneyWhole } from '@/lib/format';
import { tr } from '@/i18n/tr';
import { spacing } from '@/theme/tokens';
import { Button, Card, Chip, Row, T } from './ui';

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: spacing.xs }} accessibilityRole="none">
      <T variant="bodyStrong" accessibilityRole="header">
        {title}
      </T>
      <Row wrap>{children}</Row>
    </View>
  );
}

function PriceGroup({
  totals,
  value,
  onChange,
}: {
  totals: number[];
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  const options = priceThresholds(totals);
  if (!options.length) return null;
  return (
    <Group title={tr.filters.price}>
      <Chip
        label={tr.common.all}
        selected={value === null}
        onPress={() => onChange(null)}
        testID="fiyat-tumu"
      />
      {options.map((v) => (
        <Chip
          key={v}
          label={tr.filters.priceUnder(formatMoneyWhole(v))}
          selected={value === v}
          onPress={() => onChange(value === v ? null : v)}
          testID={`fiyat-ust-${v}`}
        />
      ))}
    </Group>
  );
}

export function FlightFilterPanel({
  value,
  onChange,
  totals,
  resultCount,
}: {
  value: FlightFilters;
  onChange: (f: FlightFilters) => void;
  totals: number[];
  resultCount: number;
}) {
  const set = (patch: Partial<FlightFilters>) => onChange({ ...value, ...patch });
  const active = activeFlightFilterCount(value);
  return (
    <Card>
      <View testID="ucus-filtreleri" style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }} wrap>
          <T variant="heading" accessibilityRole="header">
            {tr.filters.title(active)}
          </T>
          <T variant="small" accessibilityLiveRegion="polite" testID="sonuc-sayisi">
            {tr.filters.resultCount(resultCount)}
          </T>
        </Row>
        <Group title={tr.filters.stops}>
          <Chip
            label={tr.common.all}
            selected={value.maxStops === null}
            onPress={() => set({ maxStops: null })}
          />
          <Chip
            label={tr.filters.direct}
            selected={value.maxStops === 0}
            onPress={() => set({ maxStops: value.maxStops === 0 ? null : 0 })}
            testID="filtre-aktarmasiz"
          />
          <Chip
            label={tr.filters.maxOneStop}
            selected={value.maxStops === 1}
            onPress={() => set({ maxStops: value.maxStops === 1 ? null : 1 })}
          />
        </Group>
        <Group title={tr.filters.baggage}>
          <Chip
            label={tr.filters.checkedIncluded}
            selected={value.checkedBaggageOnly}
            onPress={() => set({ checkedBaggageOnly: !value.checkedBaggageOnly })}
            testID="filtre-bagaj"
          />
        </Group>
        <Group title={tr.filters.departure}>
          {DEPARTURE_BANDS.map((b) => (
            <Chip
              key={b.id}
              label={b.label}
              selected={value.departureBands.includes(b.id)}
              onPress={() => set({ departureBands: toggle(value.departureBands, b.id) })}
              testID={`filtre-saat-${b.id}`}
            />
          ))}
        </Group>
        <PriceGroup
          totals={totals}
          value={value.maxTotalMinor}
          onChange={(v) => set({ maxTotalMinor: v })}
        />
        {active ? (
          <Button
            kind="ghost"
            label={tr.filters.clear}
            onPress={() =>
              onChange({
                maxStops: null,
                checkedBaggageOnly: false,
                departureBands: [],
                maxTotalMinor: null,
              })
            }
            testID="filtre-temizle"
          />
        ) : null}
      </View>
    </Card>
  );
}

const BOARDS: Board[] = [
  'ROOM_ONLY',
  'BED_AND_BREAKFAST',
  'HALF_BOARD',
  'FULL_BOARD',
  'ALL_INCLUSIVE',
];

export function HotelFilterPanel({
  value,
  onChange,
  totals,
  resultCount,
}: {
  value: HotelFilters;
  onChange: (f: HotelFilters) => void;
  totals: number[];
  resultCount: number;
}) {
  const set = (patch: Partial<HotelFilters>) => onChange({ ...value, ...patch });
  const active = activeHotelFilterCount(value);
  return (
    <Card>
      <View testID="otel-filtreleri" style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }} wrap>
          <T variant="heading" accessibilityRole="header">
            {tr.filters.title(active)}
          </T>
          <T variant="small" accessibilityLiveRegion="polite" testID="sonuc-sayisi">
            {tr.filters.hotelCount(resultCount)}
          </T>
        </Row>
        <PriceGroup
          totals={totals}
          value={value.maxTotalMinor}
          onChange={(v) => set({ maxTotalMinor: v })}
        />
        <Group title={tr.filters.stars}>
          {[5, 4, 3, 2, 1].map((n) => (
            <Chip
              key={n}
              label={tr.common.starChip(n)}
              selected={value.stars.includes(n)}
              onPress={() => set({ stars: toggle(value.stars, n) })}
              testID={`filtre-yildiz-${n}`}
            />
          ))}
        </Group>
        <Group title={tr.filters.board}>
          {BOARDS.map((b) => (
            <Chip
              key={b}
              label={BOARD_LABELS[b]}
              selected={value.boards.includes(b)}
              onPress={() => set({ boards: toggle(value.boards, b) })}
              testID={`filtre-pansiyon-${b}`}
            />
          ))}
        </Group>
        <Group title={tr.filters.cancellation}>
          {CANCELLATION_OPTIONS.map((c) => (
            <Chip
              key={c.id}
              label={c.label}
              selected={value.cancellation.includes(c.id)}
              onPress={() => set({ cancellation: toggle(value.cancellation, c.id) })}
              testID={`filtre-iptal-${c.id}`}
            />
          ))}
        </Group>
        {active ? (
          <Button
            kind="ghost"
            label={tr.filters.clear}
            onPress={() =>
              onChange({ maxTotalMinor: null, stars: [], boards: [], cancellation: [] })
            }
            testID="filtre-temizle"
          />
        ) : null}
      </View>
    </Card>
  );
}
