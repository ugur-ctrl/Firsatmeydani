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

const PRICE_OPTIONS: { value: PriceChangeScenario; label: string; detail: string }[] = [
  { value: 'auto', label: 'Gerçek reprice sonucu', detail: 'API POST /offers/{id}/reprice ne derse' },
  { value: 'none', label: 'Fiyat değişmez', detail: 'Her zaman AWAITING_PAYMENT' },
  { value: 'force', label: 'Fiyat değişir', detail: 'Her rezervasyonda PRICE_CHANGED (+%6)' },
  { value: 'force_twice', label: 'Fiyat iki kez değişir', detail: 'İlk onayda 409 PRICE_CHANGED_AGAIN' },
];

export default function DeveloperScreen() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['mockSettings'], queryFn: loadMockSettings });
  const [saved, setSaved] = useState(false);
  if (bookingApiMode !== 'mock') {
    return (
      <Screen>
        <Notice tone="info">Uygulama canlı rezervasyon API'siyle çalışıyor (EXPO_PUBLIC_BOOKING_API=live).</Notice>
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
      <Notice tone="warning">
        Bu ekran yalnız mock modda görünür. Rezervasyon, ödeme ve kimlik adımları cihaz içi mock katmandan
        gelir; ödeme sonucu sandbox ödeme sayfasındaki düğmeyle seçilir.
      </Notice>
      <Card>
        <T variant="heading" accessibilityRole="header">
          Fiyat değişimi senaryosu
        </T>
        <OptionList options={PRICE_OPTIONS} value={s.priceChange} onSelect={(v) => update({ priceChange: v })} testIDPrefix="senaryo" />
      </Card>
      {saved ? <Notice tone="success">Kaydedildi.</Notice> : null}
      <Button
        kind="danger"
        label="Mock verisini sıfırla (rezervasyonlar, kullanıcılar)"
        onPress={async () => {
          await mockBookingApi?.reset();
          await qc.invalidateQueries();
        }}
      />
    </Screen>
  );
}
