import type { PaymentSession } from '@firsatmeydani/api-client';
import * as Linking from 'expo-linking';
import type { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { bookingApiMode } from '@/api/booking';

/**
 * Hosted checkout dönüş adresi. Sunucu bu adresi izinli listeyle doğrular (açık yönlendirme engeli):
 *   web: <origin>/rezervasyon/<id>?odeme=donus    native: firsatmeydani://rezervasyon/<id>?odeme=donus
 */
export function checkoutReturnUrl(bookingId: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/rezervasyon/${bookingId}?odeme=donus`;
  }
  return Linking.createURL(`/rezervasyon/${bookingId}`, { queryParams: { odeme: 'donus' } });
}

/**
 * Ödeme sayfasını açar. Uygulama içinde HİÇBİR kart alanı yoktur; kart verisi yalnız ödeme kuruluşunun
 * (şimdilik sandbox) barındırılan sayfasına girilir.
 *  - mock: cihaz içi sandbox sayfası (/odeme/sandbox/<id>) — gerçek sayfanın sonuç düğmelerini taklit eder
 *  - live + web: tarayıcı checkoutUrl'e yönlenir, dönüşte /rezervasyon/<id> açılır
 *  - live + iOS/Android: expo-web-browser oturumu; dönüşte durum ekranına geçilir
 */
export async function openCheckout(
  session: PaymentSession,
  router: ReturnType<typeof useRouter>,
): Promise<void> {
  if (bookingApiMode === 'mock') {
    router.push(`/odeme/sandbox/${session.id}`);
    return;
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.location.assign(session.checkoutUrl);
    return;
  }
  await WebBrowser.openAuthSessionAsync(session.checkoutUrl, checkoutReturnUrl(session.bookingId));
  router.replace(`/rezervasyon/${session.bookingId}?odeme=donus`);
}
