import { flightSearchSchema, hotelSearchSchema } from './search.schemas';
import '../../common/zod-validation.pipe';

const TODAY = '2026-12-18';
const f = flightSearchSchema(TODAY);
const h = hotelSearchSchema(TODAY);
const ok = {
  origin: 'IST',
  destination: 'AYT',
  departureDate: '2027-01-15',
  passengers: { adults: 1 },
};
const messages = (r: {
  success: boolean;
  error?: { issues: { message: string; path: PropertyKey[] }[] };
}) => r.error?.issues.map((i) => `${i.path.join('.')}: ${i.message}`) ?? [];

describe('arama isteği doğrulama', () => {
  it('geçerli isteği varsayılanlarla kabul eder', () => {
    const r = f.parse(ok);
    expect(r).toMatchObject({
      cabin: 'ECONOMY',
      sort: 'PRICE',
      passengers: { adults: 1, children: 0, infants: 0 },
    });
  });

  it('bebek sayısı yetişkini aşamaz', () => {
    const r = f.safeParse({ ...ok, passengers: { adults: 1, infants: 2 } });
    expect(r.success).toBe(false);
    expect(messages(r).join()).toMatch(
      /passengers.infants: .*bebek sayısı yetişkin sayısını aşamaz/,
    );
  });

  it('koltuklu yolcu (yetişkin + çocuk) en fazla 9', () => {
    expect(f.safeParse({ ...ok, passengers: { adults: 5, children: 5 } }).success).toBe(false);
    expect(f.safeParse({ ...ok, passengers: { adults: 5, children: 4, infants: 5 } }).success).toBe(
      true,
    );
  });

  it('en az bir yetişkin; çocuk tek başına seyahat edemez', () => {
    expect(f.safeParse({ ...ok, passengers: { adults: 0, children: 2 } }).success).toBe(false);
  });

  it('geçmiş tarih Türkiye saatine göre reddedilir', () => {
    // UTC 18 Aralık 21:30 = TR 19 Aralık 00:30 → "bugün" 19 Aralık; 18 Aralık geçmiştir.
    const trToday = '2026-12-19';
    expect(
      flightSearchSchema(trToday).safeParse({ ...ok, departureDate: '2026-12-18' }).success,
    ).toBe(false);
    expect(f.safeParse({ ...ok, departureDate: '2026-12-18' }).success).toBe(true);
  });

  it('bilinmeyen havalimanı, aynı kalkış/varış ve fazladan alan reddedilir (Türkçe mesaj)', () => {
    const r = f.safeParse({ ...ok, origin: 'XXX', destination: 'XXX', foo: 1 });
    expect(r.success).toBe(false);
    expect(messages(r).join('\n')).toMatch(/Bilinmeyen havalimanı/);
  });

  it('otel: çıkış > giriş, en fazla 30 gece, bebek ≤ yetişkin', () => {
    const base = {
      regionCode: 'AYT',
      checkIn: '2027-01-20',
      checkOut: '2027-01-23',
      occupancy: { adults: 1 },
    };
    expect(h.safeParse(base).success).toBe(true);
    expect(h.safeParse({ ...base, checkOut: '2027-01-20' }).success).toBe(false);
    expect(h.safeParse({ ...base, checkOut: '2027-03-01' }).success).toBe(false);
    expect(h.safeParse({ ...base, occupancy: { adults: 1, childAges: [0, 1] } }).success).toBe(
      false,
    );
    expect(h.safeParse({ ...base, occupancy: { adults: 1, childAges: [1, 5] } }).success).toBe(
      true,
    );
  });
});
