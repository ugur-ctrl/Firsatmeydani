import {
  computeReference,
  computeScore,
  DEAL_PARAMS,
  discountBps,
  evaluateDeal,
  medianMinor,
  Observation,
  priceFreshness,
} from './deal-scoring';

const NOW = new Date('2026-12-18T09:00:00Z');
const DAY = 86_400_000;

/** `count` gözlem, `days` farklı güne (TR) yayılmış; hepsi `price`. */
function obs(count: number, days: number, price = 100_000, currency = 'TRY'): Observation[] {
  return Array.from({ length: count }, (_, i) => ({
    priceMinor: price,
    currency,
    available: true,
    observedAt: new Date(NOW.getTime() - (1 + (i % days)) * DAY),
  }));
}

const base = {
  currency: 'TRY',
  inventory: 9,
  refundability: 'REFUNDABLE' as const,
  now: NOW,
  verifiedAt: NOW,
};

describe('fırsat puanı', () => {
  it('medyan (tek/çift sayı, tamsayı)', () => {
    expect(medianMinor([5, 1, 3])).toBe(3);
    expect(medianMinor([1, 2, 3, 4])).toBe(3); // 2,5 → yarım-yukarı
    expect(medianMinor([100, 200])).toBe(150);
  });

  it('9 gözlem → referans yok ("güncel teklif"), uydurma eski fiyat yok', () => {
    const ev = evaluateDeal({ ...base, currentMinor: 50_000, observations: obs(9, 9) });
    expect(ev.status).toBe('CURRENT_OFFER');
    expect(ev.verifiedDeal).toBe(false);
    expect(ev.reference).toBeNull();
    expect(ev).toMatchObject({
      insufficient: { reason: 'TOO_FEW_OBSERVATIONS', observationCount: 9 },
    });
  });

  it('10 gözlem ama 4 farklı gün → referans yok', () => {
    const r = computeReference(obs(10, 4), 'TRY', NOW);
    expect(r).toMatchObject({
      kind: 'insufficient',
      reason: 'TOO_FEW_DISTINCT_DAYS',
      distinctDays: 4,
    });
  });

  it('10 gözlem ve 5 farklı gün → referans (kanıtıyla)', () => {
    const r = computeReference(obs(10, 5), 'TRY', NOW);
    expect(r.kind).toBe('reference');
    if (r.kind === 'reference') {
      expect(r.evidence).toMatchObject({
        priceMinor: 100_000,
        observationCount: 10,
        distinctDays: 5,
        method: 'MEDIAN_30D',
        source: 'INTERNAL_PRICE_OBSERVATIONS',
      });
    }
  });

  it('farklı para birimi, stoksuz ve 30 günden eski gözlemler sayılmaz', () => {
    const mixed = [
      ...obs(6, 5),
      ...obs(4, 4, 100_000, 'EUR'),
      {
        priceMinor: 1,
        currency: 'TRY',
        available: false,
        observedAt: new Date(NOW.getTime() - DAY),
      },
      {
        priceMinor: 1,
        currency: 'TRY',
        available: true,
        observedAt: new Date(NOW.getTime() - 31 * DAY),
      },
    ];
    expect(computeReference(mixed, 'TRY', NOW)).toMatchObject({
      kind: 'insufficient',
      observationCount: 6,
    });
  });

  it('gün sayımı Türkiye takvim gününe göredir', () => {
    // 21:30Z ve ertesi 20:30Z: UTC'de farklı günler, TR'de aynı gün (00:30 ve 23:30).
    const o = (iso: string): Observation => ({
      priceMinor: 1000,
      currency: 'TRY',
      available: true,
      observedAt: new Date(iso),
    });
    const list = [
      o('2026-12-09T21:30:00Z'),
      o('2026-12-10T20:30:00Z'),
      o('2026-12-11T09:00:00Z'),
      o('2026-12-12T09:00:00Z'),
      o('2026-12-13T09:00:00Z'),
      o('2026-12-14T09:00:00Z'),
      o('2026-12-14T10:00:00Z'),
      o('2026-12-14T11:00:00Z'),
      o('2026-12-14T12:00:00Z'),
      o('2026-12-14T13:00:00Z'),
    ];
    const r = computeReference(list, 'TRY', NOW);
    expect(r.kind === 'reference' && r.evidence.distinctDays).toBe(5);
  });

  it('indirim eşiği %10: tam sınırda geçer, altında kalır (tamsayı bps, float hatası yok)', () => {
    expect(discountBps(100_000, 90_000)).toBe(1000);
    expect(discountBps(100_000, 90_001)).toBe(999);
    expect(discountBps(100_000, 120_000)).toBe(0);
    const at = evaluateDeal({ ...base, currentMinor: 90_000, observations: obs(10, 5) });
    const below = evaluateDeal({ ...base, currentMinor: 90_001, observations: obs(10, 5) });
    expect('criteria' in at && at.criteria.discountAtLeast10Percent).toBe(true);
    expect('criteria' in below && below.criteria.discountAtLeast10Percent).toBe(false);
    expect(below.verifiedDeal).toBe(false);
  });

  it('puan formülü (02 dokümanı) ve etiket', () => {
    // %20 indirim, tam stok, taze, iade edilebilir: 100·(0.55·0.5 + 0.2 + 0.15 + 0.1) = 72.5
    expect(
      computeScore({
        discountBps: 2000,
        inventory: 9,
        verifiedAt: NOW,
        refundability: 'REFUNDABLE',
        now: NOW,
      }),
    ).toBe(72.5);
    const ev = evaluateDeal({ ...base, currentMinor: 80_000, observations: obs(12, 6) });
    expect(ev).toMatchObject({
      status: 'VERIFIED_DEAL',
      verifiedDeal: true,
      discountBps: 2000,
      score: 72.5,
    });
    // Not: mevcut ağırlıklarla %10 indirim en fazla 58,75 puan verir; puan eşiği bağlayıcıdır (kalibrasyon notu).
    expect(
      computeScore({
        discountBps: 1000,
        inventory: 9,
        verifiedAt: NOW,
        refundability: 'REFUNDABLE',
        now: NOW,
      }),
    ).toBe(58.75);
  });

  it('15 dk teyit sınırı: tam 15 dk geçer, 1 ms fazlası etiketi düşürür', () => {
    const atLimit = evaluateDeal({
      ...base,
      currentMinor: 60_000,
      verifiedAt: new Date(NOW.getTime() - DEAL_PARAMS.verifyWindowMs),
      observations: obs(10, 5),
    });
    const over = evaluateDeal({
      ...base,
      currentMinor: 60_000,
      verifiedAt: new Date(NOW.getTime() - DEAL_PARAMS.verifyWindowMs - 1),
      observations: obs(10, 5),
    });
    expect('criteria' in atLimit && atLimit.criteria.verifiedWithin15Minutes).toBe(true);
    expect(atLimit.verifiedDeal).toBe(true);
    expect('criteria' in over && over.criteria.verifiedWithin15Minutes).toBe(false);
    expect(over.verifiedDeal).toBe(false);
  });

  it('envanter yok/bilinmiyorsa etiket yok', () => {
    expect(
      evaluateDeal({ ...base, inventory: 0, currentMinor: 60_000, observations: obs(10, 5) })
        .verifiedDeal,
    ).toBe(false);
    expect(
      evaluateDeal({ ...base, inventory: null, currentMinor: 60_000, observations: obs(10, 5) })
        .verifiedDeal,
    ).toBe(false);
  });

  it('tazelik eğrisi', () => {
    expect(priceFreshness(NOW, NOW)).toBe(1);
    expect(priceFreshness(new Date(NOW.getTime() - 15 * 60_000), NOW)).toBeCloseTo(0.5);
    expect(priceFreshness(new Date(NOW.getTime() - 2 * 3_600_000), NOW)).toBe(0);
  });
});
