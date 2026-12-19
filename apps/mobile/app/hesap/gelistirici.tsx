import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { bookingApiMode, mockBookingApi } from '@/api/booking';
import {
  DEFAULT_MOCK_SETTINGS,
  loadMockSettings,
  saveMockSettings,
  type MockSettings,
  type PriceChangeScenario,
} from '@/api/mock/settings';
import { OptionList } from '@/components/pickers';
import { Button, Card, Notice, Screen, T } from '@/components/ui';
import { tr } from '@/i18n/tr';

const PRICE_OPTIONS = (['auto', 'none', 'force', 'force_twice'] as PriceChangeScenario[]).map(
  (value) => ({ value, ...tr.developer.scenarios[value] }),
);

export default function DeveloperScreen() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['mockSettings'], queryFn: loadMockSettings });
  const [saved, setSaved] = useState(false);
  if (bookingApiMode !== 'mock') {
    return (
      <Screen>
        <Notice tone="info">{tr.developer.liveMode}</Notice>
      </Screen>
    );
  }
  const s = q.data ?? DEFAULT_MOCK_SETTINGS;
  const update = async (patch: Partial<MockSettings>) => {
    const next = { ...s, ...patch };
    await saveMockSettings(next);
    qc.setQueryData(['mockSettings'], next);
    setSaved(true);
  };
  return (
    <Screen testID="gelistirici">
      <Notice tone="warning">{tr.developer.intro}</Notice>
      <Card>
        <T variant="heading" accessibilityRole="header">
          {tr.developer.priceScenario}
        </T>
        <OptionList
          options={PRICE_OPTIONS}
          value={s.priceChange}
          onSelect={(v) => update({ priceChange: v })}
          testIDPrefix="senaryo"
        />
      </Card>
      {saved ? <Notice tone="success">{tr.developer.saved}</Notice> : null}
      <Button
        kind="danger"
        label={tr.developer.reset}
        onPress={async () => {
          await mockBookingApi?.reset();
          await qc.invalidateQueries();
        }}
      />
    </Screen>
  );
}
