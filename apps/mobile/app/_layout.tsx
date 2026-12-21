// Yalnız kullanılan kalınlıklar: paket kökünden içe aktarmak tüm kalınlıkları (≈6,5 MB) pakete katar.
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { Outfit_700Bold } from '@expo-google-fonts/outfit/700Bold';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OfflineBanner } from '@/components/states';
import { AuthProvider } from '@/state/auth';
import { tr } from '@/i18n/tr';
import { useOnline } from '@/state/network';
import { colors, setColorScheme } from '@/theme/tokens';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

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
  // Yazı tipleri yüklenemezse (ör. çevrimdışı ilk açılış) sistem yazı tipiyle devam edilir.
  const [fontsLoaded, fontError] = useFonts({
    Outfit_600SemiBold,
    Outfit_700Bold,
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const ready = fontsLoaded || fontError != null;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  // Koyu tema (FG-09): sistem tercihi değişince renk token'ları ve stil önbelleği
  // yeni şemaya geçer; ekran ağacı key ile yeniden kurulur. Sorgu önbelleği ve oturum korunur.
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  setColorScheme(scheme);

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.ink,
      border: colors.border,
      notification: colors.brand,
    },
  };

  if (!ready) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={client}>
        <AuthProvider>
          <ThemeProvider value={navTheme}>
            <OnlineGate key={scheme}>
              <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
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
                <Stack.Screen name="hesap/lisanslar" options={{ title: tr.screens.licenses }} />
                <Stack.Screen name="hesap/gelistirici" options={{ title: tr.screens.developer }} />
                <Stack.Screen
                  name="personel"
                  options={{ headerShown: false, title: tr.staff.title }}
                />
              </Stack>
            </OnlineGate>
          </ThemeProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
