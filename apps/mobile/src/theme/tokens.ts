/**
 * Tasarım token'ları — renk, boşluk, köşe, tipografi ve dokunma hedefi tek yerde.
 *
 * Marka: "Meydan + Bilet" (Uğur kararı 21.12.2026, docs/MIMARI_OZET.md). Ayrıntı, roller ve koyu tema:
 * docs/tasarim/GORSEL_DIL.md "Marka: Meydan + Bilet". Kesinleşmeden önce tescil taraması ve tasarımcı
 * çizimi gerekiyor; değerler o aşamada ince ayar görebilir. Rakip sitelerin renk/logo/metinleri kullanılmaz.
 *
 *   brand   = Kiremit #B5432C — yalnız marka işareti/logo alanı (eylem rengi DEĞİL; hata kırmızısıyla karışmasın).
 *   primary = Ege turkuazı, arayüz tonu #006E73 (marka değeri #007C80) — düğme, bağlantı, seçim, odak.
 *   deal    = Zeytin yaprağı #3D6B21 — yalnız "doğrulanmış fırsat" ve kesin sonuç (success).
 *   danger  = Ahududu #A8174F — kiremitten ayrışan hata rengi. warning = kehribar (mandalinadan ayrı).
 *   Mandalina (#FF8A3D) vurgu rengi yalnız dekoratif; henüz token değil (bkz. GORSEL_DIL.md).
 *
 * Kontrast (WCAG 2.1 AA; src/theme/tokens.test.ts ile doğrulanır), beyaz zeminde: ink 15.5 · inkMuted 7.3 ·
 *   primary 6.0 · deal 6.3 · danger 7.2 · brand 5.5 (beyaz metin bu renklerin üstünde de aynı oran) ·
 *   krem zeminde (background) en düşük metin oranı 5.2 (brand) · yumuşak zeminlerde ≥5.2 ·
 *   warningText/warningSoft 7.7 · mockText/mockSoft 7.9 · inputBorder 4.7 (UI bileşeni ≥3:1).
 */
export const colors = {
  background: '#FBF7F2',
  surface: '#FFFFFF',
  surfaceAlt: '#F4EDE4',
  ink: '#1F2430',
  inkMuted: '#575563',
  inkInverse: '#FFFFFF',
  border: '#E6DCCF',
  inputBorder: '#7C7269',
  brand: '#B5432C',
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
