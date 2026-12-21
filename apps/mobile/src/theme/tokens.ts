/**
 * Tasarım token'ları — renk, boşluk, köşe, tipografi ve dokunma hedefi tek yerde.
 *
 * Marka kimliği açık karardır (docs/MIMARI_OZET.md #4). Buradaki kimlik GEÇİCİ ve nötrdür:
 * derin mavi birincil renk, yeşil yalnız "doğrulanmış fırsat" anlamında, sistem yazı tipi.
 * Rakip sitelerin renk/logo/metinleri kullanılmaz.
 *
 * Kontrast (WCAG 2.1 AA; src/theme/tokens.test.ts ile doğrulanır):
 *   beyaz zeminde ink 15.8 · inkMuted 7.6 · primary 6.7 · deal 6.5 · danger 6.6 (beyaz metin bu
 *   renklerin üstünde de aynı oran) · yumuşak zeminlerde (primarySoft/dealSoft/dangerSoft) ≥5.7 ·
 *   warningText/warningSoft 7.7 · mockText/mockSoft 8.4 · inputBorder 4.2 (UI bileşeni ≥3:1).
 *
 * Görsel dil, token tablosu, önerilen koyu tema paleti ve tüm hesaplanmış kontrast oranları:
 * docs/tasarim/GORSEL_DIL.md. Koyu tema henüz uygulanmadı (bkz. docs/tasarim/FRONTEND_GOREVLERI.md).
 */
export const colors = {
  background: '#F4F6F8',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF1F5',
  ink: '#1A2330',
  inkMuted: '#4A5565',
  inkInverse: '#FFFFFF',
  border: '#D5DCE4',
  inputBorder: '#717C8A',
  primary: '#0B5CAD',
  primaryPressed: '#084887',
  primarySoft: '#E3EEF9',
  deal: '#0E6B47',
  dealSoft: '#E2F3EB',
  warningSoft: '#FFF4D6',
  warningText: '#6E4400',
  danger: '#B42318',
  dangerSoft: '#FDECEA',
  success: '#0E6B47',
  successSoft: '#E2F3EB',
  mockSoft: '#EEF0F3',
  mockText: '#3D4652',
  focus: '#0B5CAD',
} as const;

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

/** Yazı boyutları; dinamik yazı boyutu (allowFontScaling) açık kalır, sabit yükseklik kullanılmaz. */
export const typography = {
  display: { fontSize: 26, lineHeight: 32, fontWeight: '700' as const },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '700' as const },
  heading: { fontSize: 17, lineHeight: 23, fontWeight: '600' as const },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  bodyStrong: { fontSize: 15, lineHeight: 21, fontWeight: '600' as const },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  price: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700' as const,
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
