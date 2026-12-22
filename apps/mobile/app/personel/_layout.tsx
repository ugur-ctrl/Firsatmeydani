import { Redirect, Stack } from 'expo-router';
import { config } from '@/config/env';
import { tr } from '@/i18n/tr';
import { colors } from '@/theme/tokens';

/** Personel paneli (backoffice). Oturum bellekte: src/staff/session.ts. */
export default function StaffLayout() {
  // Panel gerçek API ister; sunucusuz test sürümünde derin bağlantıyla da açılmaz.
  if (config.serverless) return <Redirect href="/" />;
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.ink },
        contentStyle: { backgroundColor: colors.background },
        headerBackTitle: tr.common.back,
      }}
    >
      <Stack.Screen name="index" options={{ title: tr.staff.title }} />
      <Stack.Screen name="rezervasyonlar/index" options={{ title: tr.staff.nav.bookings }} />
      <Stack.Screen name="rezervasyonlar/[bookingId]" options={{ title: tr.staff.detail.title }} />
      <Stack.Screen name="inceleme" options={{ title: tr.staff.nav.manualReview }} />
      <Stack.Screen name="iadeler" options={{ title: tr.staff.nav.refunds }} />
      <Stack.Screen name="iptal-talepleri" options={{ title: tr.staff.nav.cancellations }} />
      <Stack.Screen name="saglayicilar" options={{ title: tr.staff.nav.providers }} />
      <Stack.Screen name="mutabakat" options={{ title: tr.staff.nav.reconciliation }} />
      <Stack.Screen name="denetim" options={{ title: tr.staff.nav.audit }} />
    </Stack>
  );
}
