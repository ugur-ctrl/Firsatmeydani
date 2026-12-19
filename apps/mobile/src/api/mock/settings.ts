import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Mock rezervasyon katmanının senaryo ayarları (yalnız `EXPO_PUBLIC_BOOKING_API=mock`).
 * Hesap → "Geliştirici: mock senaryoları" ekranından veya e2e testinde localStorage'a yazılarak seçilir.
 */
export type PriceChangeScenario =
  /** Gerçek API'de POST /offers/{id}/reprice çağrılır; sonucu neyse o (CONFIRMED / PRICE_CHANGED / SOLD_OUT). */
  | 'auto'
  /** Fiyat hiç değişmez. */
  | 'none'
  /** Her rezervasyonda fiyat %6 artar → PRICE_CHANGED. */
  | 'force'
  /** %6 artar; ilk onayda bir kez daha değişir → 409 PRICE_CHANGED_AGAIN. */
  | 'force_twice';

export interface MockSettings {
  priceChange: PriceChangeScenario;
  /** Ödeme sonrası her durum adımı arasındaki süre (ms). */
  stepMs: number;
  /** "Geç onay" senaryosunda sağlayıcı onayının gecikmesi (ms). */
  lateConfirmMs: number;
}

export const DEFAULT_MOCK_SETTINGS: MockSettings = {
  priceChange: 'auto',
  stepMs: 1500,
  lateConfirmMs: 12000,
};

export const MOCK_SETTINGS_KEY = 'fm.mock.settings.v1';

export async function loadMockSettings(): Promise<MockSettings> {
  try {
    const raw = await AsyncStorage.getItem(MOCK_SETTINGS_KEY);
    return raw ? { ...DEFAULT_MOCK_SETTINGS, ...(JSON.parse(raw) as Partial<MockSettings>) } : DEFAULT_MOCK_SETTINGS;
  } catch {
    return DEFAULT_MOCK_SETTINGS;
  }
}

export async function saveMockSettings(s: MockSettings): Promise<void> {
  await AsyncStorage.setItem(MOCK_SETTINGS_KEY, JSON.stringify(s));
}

/** Sandbox ödeme sayfasındaki sonuç düğmeleri (gerçek sayfadaki "başarılı / reddedildi / 3DS" + sağlayıcı senaryoları). */
export type CheckoutOutcome =
  | 'success'
  | 'success_late_confirm'
  | 'success_booking_failed'
  | 'declined'
  | 'three_ds_failed';

export const CHECKOUT_OUTCOMES: { id: CheckoutOutcome; label: string; hint: string }[] = [
  { id: 'success', label: 'Ödeme başarılı', hint: 'Sağlayıcı birkaç saniye içinde onaylar.' },
  {
    id: 'success_late_confirm',
    label: 'Ödeme başarılı, sağlayıcı onayı gecikir',
    hint: 'Rezervasyon bir süre "onay bekleniyor" durumunda kalır.',
  },
  {
    id: 'success_booking_failed',
    label: 'Ödeme başarılı, sağlayıcı rezervasyonu yapamaz',
    hint: 'Rezervasyon başarısız olur ve tutar iade edilir.',
  },
  { id: 'declined', label: 'Ödeme reddedildi', hint: 'Banka işlemi reddeder.' },
  { id: 'three_ds_failed', label: '3D Secure doğrulaması başarısız', hint: 'Doğrulama tamamlanamaz.' },
];
