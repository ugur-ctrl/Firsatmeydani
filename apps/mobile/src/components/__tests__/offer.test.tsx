import { fireEvent, render, screen } from '@testing-library/react-native';
import { tr } from '@/i18n/tr';
import { formatMoney } from '@/lib/format';
import { currentOffer, price, tl, verifiedDeal } from '@/test/fixtures';
import { allRenderedText as allText } from '@/test/text';
import { DealBadge, PriceBreakdown, ProviderLine } from '../offer';

describe('PriceBreakdown (fiyat kartı)', () => {
  it('toplamı ve taban/vergi/ücret kırılımını TL olarak gösterir', async () => {
    const p = price(250000); // 2.500,00 TL; vergi 450,00; ücret 49,90
    await render(<PriceBreakdown price={p} />);
    expect(screen.getByTestId('fiyat-karti-toplam')).toHaveTextContent('2.500,00\u00a0TL');
    expect(screen.getByTestId('fiyat-karti-taban')).toHaveTextContent(formatMoney(p.base));
    expect(screen.getByTestId('fiyat-karti-vergi')).toHaveTextContent('450,00\u00a0TL');
    expect(screen.getByTestId('fiyat-karti-ucret')).toHaveTextContent('49,90\u00a0TL');
    expect(screen.getByText(tr.common.totalInclusive)).toBeTruthy();
    // taban + vergi + ücret = toplam
    expect(p.base.amountMinor + p.taxes.amountMinor + p.fees.amountMinor).toBe(p.total.amountMinor);
  });

  it('kısa görünümde tek satır kırılım ve erişilebilir özet verir', async () => {
    await render(<PriceBreakdown price={price(100000)} compact />);
    expect(screen.getByTestId('fiyat-karti-kisa-kirilim')).toHaveTextContent(/Taban .* Vergi/);
    expect(
      screen.getByLabelText(/^Toplam 1\.000,00\sTL, vergi ve servis bedeli dahil/),
    ).toBeTruthy();
    expect(screen.queryByTestId('fiyat-karti-taban')).toBeNull();
  });

  it('döviz çevrimi varsa test kur notunu gösterir', async () => {
    const p = price(100000, {
      fx: { from: 'EUR', to: 'TRY', rate: '37.50', asOf: '2026-12-18', source: 'MOCK_FX_TABLE' },
    } as never);
    await render(<PriceBreakdown price={p} />);
    expect(screen.getByTestId('fiyat-karti-kur')).toHaveTextContent(/test kur/);
  });
});

describe('DealBadge (fırsat rozeti)', () => {
  it('verifiedDeal false iken "Doğrulanmış fırsat" görünmez, yalnız "Güncel teklif"', async () => {
    await render(<DealBadge deal={currentOffer} currentUnit={tl(240000)} />);
    expect(screen.queryByText(tr.deal.verified)).toBeNull();
    expect(screen.getByTestId('firsat-guncel')).toBeTruthy();
    expect(screen.getByText(tr.deal.current)).toBeTruthy();
  });

  it('verifiedDeal false ama referans/yüzde dolu olsa bile rozet çıkmaz', async () => {
    const sneaky = { ...verifiedDeal, verifiedDeal: false };
    await render(<DealBadge deal={sneaky} currentUnit={tl(240000)} />);
    expect(screen.queryByText(tr.deal.verified)).toBeNull();
    expect(allText()).not.toMatch(/%/);
  });

  it('doğrulanmış fırsatta TL farkını ve referans kaynağını gösterir, yüzde asla göstermez', async () => {
    expect(verifiedDeal.discountPercent).toBeGreaterThan(0);
    await render(<DealBadge deal={verifiedDeal} currentUnit={tl(240000)} />);
    expect(screen.getByText(tr.deal.verified)).toBeTruthy();
    expect(screen.getByText(/Son 30 günün referans fiyatından 800,00 TL düşük/)).toBeTruthy();
    expect(screen.getByTestId('firsat-referans')).toHaveTextContent(/gözlem/);
    // Uzun açıklama açılır bölümde (FG-16): kapalıyken yok, açınca kaynak ve gün sayısı görünür.
    expect(screen.queryByTestId('firsat-kaynak')).toBeNull();
    const toggle = screen.getByTestId('firsat-referans-ac');
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
    await fireEvent.press(toggle);
    expect(screen.getByTestId('firsat-referans-ac').props.accessibilityState).toMatchObject({
      expanded: true,
    });
    expect(screen.getByTestId('firsat-kaynak')).toHaveTextContent(/15/);
    const text = allText();
    expect(text).toContain(tr.deal.verified); // toplayıcı gerçekten metin görüyor
    expect(text).not.toMatch(/%/);
    expect(text).not.toMatch(/24[,.]87|indirim/i);
  });

  it('kısa görünümde de yüzde yok', async () => {
    await render(<DealBadge deal={verifiedDeal} currentUnit={tl(240000)} compact />);
    expect(allText()).not.toMatch(/%/);
  });
});

describe('ProviderLine', () => {
  it('sağlayıcı adını, mock işaretini ve "x dk önce doğrulandı" bilgisini gösterir', async () => {
    await render(
      <ProviderLine
        provider={{ id: 'mock-ucus-a', name: 'Deneme Uçuş A', mock: true }}
        lastVerifiedAt="2026-12-18T09:55:00.000Z"
        now={new Date('2026-12-18T10:02:00.000Z')}
      />,
    );
    expect(screen.getByText(tr.common.providerLabel('Deneme Uçuş A'))).toBeTruthy();
    expect(screen.getByText(tr.common.mockProvider)).toBeTruthy();
    expect(screen.getByTestId('son-dogrulama')).toHaveTextContent(/7 dk önce doğrulandı/);
  });
});
