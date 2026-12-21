import { colors } from './tokens';

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe('tasarım token kontrastı (WCAG 2.1 AA)', () => {
  const text: [keyof typeof colors, keyof typeof colors][] = [
    ['ink', 'surface'],
    ['ink', 'background'],
    ['inkMuted', 'surface'],
    ['inkMuted', 'background'],
    ['inkMuted', 'surfaceAlt'],
    ['primary', 'surface'],
    ['primary', 'primarySoft'],
    ['inkInverse', 'primary'],
    ['inkInverse', 'primaryPressed'],
    ['deal', 'surface'],
    ['deal', 'dealSoft'],
    ['inkInverse', 'deal'],
    ['danger', 'surface'],
    ['danger', 'dangerSoft'],
    ['inkInverse', 'danger'],
    ['warningText', 'warningSoft'],
    ['success', 'successSoft'],
    ['mockText', 'mockSoft'],
    ['inkInverse', 'brand'],
    ['brand', 'background'],
    ['primary', 'background'],
    ['deal', 'background'],
    ['danger', 'background'],
  ];
  it.each(text)('%s / %s metin ≥ 4.5:1', (fg, bg) => {
    expect(contrast(colors[fg], colors[bg])).toBeGreaterThanOrEqual(4.5);
  });
  it('form alanı kenarlığı ≥ 3:1', () => {
    expect(contrast(colors.inputBorder, colors.surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(colors.inputBorder, colors.background)).toBeGreaterThanOrEqual(3);
  });
});
