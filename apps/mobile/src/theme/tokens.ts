/**
 * Tasarım token'ları — renk, boşluk, köşe, tipografi ve dokunma hedefi tek yerde.
 *
 * Marka: "Meydan + Bilet" (Uğur kararı 21.12.2026, docs/MIMARI_OZET.md). Ayrıntı, roller ve koyu tema:
 * docs/tasarim/GORSEL_DIL.md "Marka: Meydan + Bilet". Kesinleşmeden önce tescil taraması ve tasarımcı
 * çizimi gerekiyor; değerler o aşamada ince ayar görebilir. Rakip sitelerin renk/logo/metinleri kullanılmaz.
 *
 *   brand   = Logo "Kesişim" (Uğur kararı 21.12.2026, docs/tasarim/logo-v2): turkuaz kare #006E73, safran daire
 *             brandSun #F2C14E, kesişim brandOverlap #0B3F42. Yalnız logo alanında kullanılır.
 *   primary = Ege turkuazı, arayüz tonu #006E73 (marka değeri #007C80) — düğme, bağlantı, seçim, odak.
 *   deal    = Zeytin yaprağı #3D6B21 — yalnız "doğrulanmış fırsat" ve kesin sonuç (success).
 *   danger  = Ahududu #A8174F — kiremitten ayrışan hata rengi. warning = kehribar (mandalinadan ayrı).
 *   Mandalina (#FF8A3D) vurgu rengi yalnız dekoratif; henüz token değil (bkz. GORSEL_DIL.md).
 *
 * Kontrast (WCAG 2.1 AA; src/theme/tokens.test.ts ile doğrulanır), beyaz zeminde: ink 15.5 · inkMuted 7.3 ·
 *   primary 6.0 · deal 6.3 · danger 7.2 · brand 6.0 (beyaz metin bu renklerin üstünde de aynı oran) ·
 *   krem zeminde (background) en düşük metin oranı 5.6 · yumuşak zeminlerde ≥5.2 ·
 *   warningText/warningSoft 7.7 · mockText/mockSoft 7.9 · inputBorder 4.7 (UI bileşeni ≥3:1).
 */
export const colorsLight = {
  background: '#FBF7F2',
  surface: '#FFFFFF',
  surfaceAlt: '#F4EDE4',
  ink: '#1F2430',
  inkMuted: '#575563',
  inkInverse: '#FFFFFF',
  border: '#E6DCCF',
  inputBorder: '#7C7269',
  brand: '#006E73',
  brandSun: '#F2C14E',
  brandOverlap: '#0B3F42',
  primary: '#006E73',
  primaryPressed: '#00555A',
  primarySoft: '#E1F1F0',
  deal: '#3D6B21',
  dealSoft: '#EAF2E1',
  warningSoft: '#FFF4D6',
  warningText: '#6E4400',
  danger: '#A8174F',
  dangerSoft: '#FCE9EF',
  success: '#3D6B21',
  successSoft: '#EAF2E1',
  mockSoft: '#EFEAE3',
  mockText: '#4A4540',
  focus: '#006E73',
  /** Mandalina (FG-22): yalnız dekor/dolgu; metin rengi olarak kullanılmaz, üstünde metin `accentInk`. */
  accent: '#FF8A3D',
  accentInk: '#1F2430',
} as const;

export type ColorToken = keyof typeof colorsLight;
export type Palette = Record<ColorToken, string>;

/** Koyu tema (FG-09, GORSEL_DIL.md §2). Dolu düğme metni koyu: inkInverse = #14161C. */
export const colorsDark: Palette = {
  background: '#14161C',
  surface: '#1C1F27',
  surfaceAlt: '#262A33',
  ink: '#EDE9E3',
  inkMuted: '#B3ADA5',
  inkInverse: '#14161C',
  border: '#353A45',
  inputBorder: '#857D74',
  brand: '#3FB3B3',
  brandSun: '#F2C14E',
  brandOverlap: '#0B3F42',
  primary: '#5FC4C4',
  primaryPressed: '#8FD8D6',
  primarySoft: '#123638',
  deal: '#9CC76E',
  dealSoft: '#22311A',
  warningSoft: '#3A2C0B',
  warningText: '#F5CF7A',
  danger: '#FF8FB0',
  dangerSoft: '#3D1424',
  success: '#9CC76E',
  successSoft: '#22311A',
  mockSoft: '#2A2D35',
  mockText: '#CFC9C1',
  focus: '#5FC4C4',
  accent: '#FF8A3D',
  accentInk: '#1F2430',
};

export type ColorScheme = 'light' | 'dark';
let scheme: ColorScheme = 'light';
const palettes: Record<ColorScheme, Palette> = { light: colorsLight, dark: colorsDark };

/**
 * Etkin tema. Kök düzen (app/_layout.tsx) sistem ayarını (`useColorScheme`) buraya yazar ve ağacı tema
 * değişiminde yeniden kurar; bileşenler `colors.x` okumaya devam eder (tek kaynak, ek kanca gerekmez).
 */
export function setColorScheme(next: ColorScheme): void {
  scheme = next;
}
export function getColorScheme(): ColorScheme {
  return scheme;
}

/** Etkin temanın renkleri (okuma anında çözülür). */
export const colors = {} as Palette;
for (const key of Object.keys(colorsLight) as ColorToken[]) {
  Object.defineProperty(colors, key, { enumerable: true, get: () => palettes[scheme][key] });
}

/** Renk içeren StyleSheet'ler için: her tema için bir kez üretilir, okuma anında etkin tema seçilir. */
export function themedStyles<S extends object>(factory: () => S): S {
  const cache: Partial<Record<ColorScheme, S>> = {};
  return new Proxy({} as S, {
    get: (_t, prop) => (cache[scheme] ??= factory())[prop as keyof S],
  });
}

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = { sm: 6, md: 10, lg: 14, pill: 999 } as const;

/**
 * Yazı tipi aileleri (FG-21; GORSEL_DIL.md §8.3) — aile adları TEK YERDE. Başlık Outfit, arayüz Inter (OFL 1.1).
 * Yüklenen adlar app/_layout.tsx'teki `useFonts` anahtarlarıyla aynıdır. Yazı tipi değişirse yalnız burası ve
 * yükleme listesi değişir.
 */
export const fonts = {
  heading600: 'Outfit_600SemiBold',
  heading700: 'Outfit_700Bold',
  body400: 'Inter_400Regular',
  body600: 'Inter_600SemiBold',
  body700: 'Inter_700Bold',
} as const;

/** Yazı boyutları; dinamik yazı boyutu (allowFontScaling) açık kalır, sabit yükseklik kullanılmaz. */
// fontWeight verilmez: ağırlık aile adında (Android'de özel ailede fontWeight yedek yazı tipine düşürür).
export const typography = {
  display: { fontSize: 26, lineHeight: 32, fontFamily: fonts.heading700 },
  title: { fontSize: 20, lineHeight: 26, fontFamily: fonts.heading700 },
  heading: { fontSize: 17, lineHeight: 23, fontFamily: fonts.heading600 },
  body: { fontSize: 15, lineHeight: 21, fontFamily: fonts.body400 },
  bodyStrong: { fontSize: 15, lineHeight: 21, fontFamily: fonts.body600 },
  small: { fontSize: 13, lineHeight: 18, fontFamily: fonts.body400 },
  price: {
    fontSize: 22,
    lineHeight: 28,
    fontFamily: fonts.body700,
    // FG-12: tutarlarda sabit genişlikli rakam (fiyat değişti kartlarında hizalı)
    fontVariant: ['tabular-nums' as const],
  },
} as const;

/** Apple HIG / WCAG 2.5.5 hedefi: en az 44×44 pt dokunma alanı. */
export const MIN_TOUCH = 44;

/** Geniş ekranda (web/masaüstü, tablet) içerik genişliği sınırı. */
export const CONTENT_MAX_WIDTH = 960;

/** Dinamik yazı boyutu üst sınırı (taşmayı önlemek için çok büyük ölçekte sınırlanır). */
export const MAX_FONT_SCALE = 2;
