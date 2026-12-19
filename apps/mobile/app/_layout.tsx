import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OfflineBanner } from '@/components/states';
import { AuthProvider } from '@/state/auth';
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
                headerBackTitle: 'Geri',
              }}
            >
              <Stack.Screen name="(sekmeler)" options={{ headerShown: false, title: 'Fırsatmeydanı' }} />
              <Stack.Screen name="ucus/sonuclar" options={{ title: 'Uçuş sonuçları' }} />
              <Stack.Screen name="otel/sonuclar" options={{ title: 'Otel sonuçları' }} />
              <Stack.Screen name="teklif/[offerId]" options={{ title: 'Teklif detayı' }} />
              <Stack.Screen name="rezervasyon/bilgiler/[offerId]" options={{ title: 'Yolcu ve iletişim bilgileri' }} />
              <Stack.Screen name="rezervasyon/[bookingId]/index" options={{ title: 'Rezervasyon durumu' }} />
              <Stack.Screen name="rezervasyon/[bookingId]/fiyat-onayi" options={{ title: 'Fiyat değişikliği' }} />
              <Stack.Screen name="rezervasyon/[bookingId]/odeme" options={{ title: 'Ödeme' }} />
              <Stack.Screen name="rezervasyon/[bookingId]/iptal" options={{ title: 'İptal veya değişiklik' }} />
              <Stack.Screen name="odeme/sandbox/[sessionId]" options={{ title: 'Sandbox ödeme (mock)' }} />
              <Stack.Screen name="hesap/giris" options={{ title: 'Giriş yap' }} />
              <Stack.Screen name="hesap/kayit" options={{ title: 'Hesap oluştur' }} />
              <Stack.Screen name="hesap/bildirimler" options={{ title: 'Bildirimler' }} />
              <Stack.Screen name="hesap/gelistirici" options={{ title: 'Mock senaryoları' }} />
            </Stack>
          </OnlineGate>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
