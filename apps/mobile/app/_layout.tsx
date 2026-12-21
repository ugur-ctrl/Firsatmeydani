import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OfflineBanner } from '@/components/states';
import { AuthProvider } from '@/state/auth';
import { tr } from '@/i18n/tr';
import { useOnline } from '@/state/network';
import { colors } from '@/theme/tokens';

function OnlineGate({ children }: { children: React.ReactNode }) {
  const online = useOnline();
  return (
    <View style={{ flex: 1 }}>
      {online ? null : <OfflineBanner />}
      {children}
    </View>
  );
}

export default function RootLayout() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } },
      }),
  );
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={client}>
        <AuthProvider>
          <OnlineGate>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.surface },
                headerTintColor: colors.primary,
                headerTitleStyle: { color: colors.ink },
                contentStyle: { backgroundColor: colors.background },
                headerBackTitle: tr.common.back,
              }}
            >
              <Stack.Screen
                name="(sekmeler)"
                options={{ headerShown: false, title: tr.brand.name }}
              />
              <Stack.Screen name="ucus/sonuclar" options={{ title: tr.screens.flightResults }} />
              <Stack.Screen name="otel/sonuclar" options={{ title: tr.screens.hotelResults }} />
              <Stack.Screen name="teklif/[offerId]" options={{ title: tr.screens.offer }} />
              <Stack.Screen
                name="rezervasyon/bilgiler/[offerId]"
                options={{ title: tr.screens.travellers }}
              />
              <Stack.Screen
                name="rezervasyon/[bookingId]/index"
                options={{ title: tr.screens.bookingStatus }}
              />
              <Stack.Screen
                name="rezervasyon/[bookingId]/fiyat-onayi"
                options={{ title: tr.screens.priceChange }}
              />
              <Stack.Screen
                name="rezervasyon/[bookingId]/odeme"
                options={{ title: tr.screens.payment }}
              />
              <Stack.Screen
                name="rezervasyon/[bookingId]/iptal"
                options={{ title: tr.screens.cancellation }}
              />
              <Stack.Screen
                name="odeme/sandbox/[sessionId]"
                options={{ title: tr.screens.sandbox }}
              />
              <Stack.Screen name="hesap/giris" options={{ title: tr.screens.login }} />
              <Stack.Screen name="hesap/kayit" options={{ title: tr.screens.register }} />
              <Stack.Screen
                name="hesap/bildirimler"
                options={{ title: tr.screens.notifications }}
              />
              <Stack.Screen name="hesap/gelistirici" options={{ title: tr.screens.developer }} />
              <Stack.Screen
                name="personel"
                options={{ headerShown: false, title: tr.staff.title }}
              />
            </Stack>
          </OnlineGate>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
