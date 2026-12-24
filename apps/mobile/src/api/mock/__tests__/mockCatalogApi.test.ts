import { AIRPORTS, HOTEL_REGIONS } from '@/data/airports';
import { createMockCatalogApi } from '../mockCatalogApi';

const NOW = Date.parse('2026-12-22T09:00:00Z');
const make = (random = 0.9, now = NOW) =>
  createMockCatalogApi({ now: () => now, random: () => random, delayMs: 0 });
const search = {
  origin: 'IST',
  destination: 'AYT',
  departureDate: '2027-01-05',
  passengers: { adults: 2, children: 1, infants: 1 },
};
const stay = {
  regionCode: 'AYT',
  checkIn: '2027-01-05',
  checkOut: '2027-01-08',
  occupancy: { adults: 2, childAges: [0, 17] },
};

describe('sunucusuz katalog', () => {
  it('her havalimanı çifti ve otel bölgesi için hatasız yanıt verir', async () => {
    const api = make();
    const empty: string[] = [];
    for (const a of AIRPORTS)
      for (const b of AIRPORTS) {
        if (a.code === b.code) continue;
        const r = await api.searchFlights({
          ...search,
          origin: a.code,
          destination: b.code,
          passengers: { adults: 1 },
        });
        if (!r.results.length) empty.push(`${a.code}-${b.code}`);
      }
    // Aynı şehrin iki havalimanı; SAW'dan CDG/DXB'ye uçan taşıyıcı yok.
    expect(empty.sort()).toEqual(
      ['IST-SAW', 'SAW-IST', 'SAW-CDG', 'CDG-SAW', 'SAW-DXB', 'DXB-SAW'].sort(),
    );
    for (const r of HOTEL_REGIONS) {
      const { hotels } = await api.searchHotels({
        ...stay,
        regionCode: r.code,
        occupancy: { adults: 2 },
      });
      expect(hotels.length).toBeGreaterThan(0);
    }
  }, 20_000); // 139 arama: yavaş CI makinesinde varsayılan 5 sn yetmeyebilir

  it('fiyat kırılımı tutarlı, kimlik sözleşmeye uygun ve ucuzdan pahalıya sıralı', async () => {
    const { results } = await make().searchFlights(search);
    expect(results.length).toBeGreaterThan(3);
    for (const r of results) {
      expect(r.offerId).toMatch(/^fo_[0-9a-f]{32}$/);
      const p = r.price;
      expect(p.base.amountMinor + p.taxes.amountMinor + p.fees.amountMinor).toBe(
        p.total.amountMinor,
      );
      expect(p.perPassenger.reduce((s, x) => s + x.total.amountMinor, 0)).toBe(p.total.amountMinor);
      expect(r.itinerary.departureLocal.slice(0, 10)).toBe('2027-01-05');
    }
    const totals = results.map((r) => r.price.total.amountMinor);
    expect(totals).toEqual([...totals].sort((a, b) => a - b));
    expect(new Set(results.map((r) => r.offerId)).size).toBe(results.length);
  });

  it('teklif, uygulama yeniden açılınca (yeni örnek) aynı içerikle bulunur', async () => {
    const f = (await make().searchFlights(search)).results[0]!;
    expect((await make().getOffer(f.offerId)).offer).toEqual(f);
    const { hotels } = await make().searchHotels(stay);
    for (const o of hotels.flatMap((h) => h.offers)) {
      expect(o.offerId).toMatch(/^ro_[0-9a-f]{32}$/);
      expect((await make().getOffer(o.offerId)).offer).toEqual(o);
    }
  });

  it('bozuk kimlik ve geçmiş tarih 404 verir', async () => {
    const id = (await make().searchFlights(search)).results[0]!.offerId;
    const broken = id.slice(0, 5) + (id[5] === '0' ? '1' : '0') + id.slice(6);
    await expect(make().getOffer(broken)).rejects.toMatchObject({ code: 'OFFER_NOT_FOUND' });
    await expect(make(0.9, NOW + 60 * 86_400_000).getOffer(id)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('yeniden doğrulama: aynı, değişti (kalıcı) ve tükendi', async () => {
    const id = (await make().searchFlights(search)).results[0]!.offerId;
    expect((await make().repriceOffer(id)).status).toBe('CONFIRMED');
    const api = make(0.1);
    const changed = await api.repriceOffer(id);
    expect(changed.status).toBe('PRICE_CHANGED');
    expect(changed.difference!.amountMinor).toBe(
      changed.currentPrice!.amountMinor - changed.previousPrice.amountMinor,
    );
    expect((await api.getOffer(id)).offer.price.total).toEqual(changed.currentPrice);
    const gone = make(0);
    expect((await gone.repriceOffer(id)).status).toBe('SOLD_OUT');
    await expect(gone.getOffer(id)).rejects.toMatchObject({ status: 404 });
  });

  it('fırsatlar gerçekten referansın en az %10 altında ve teklifi açılabiliyor', async () => {
    const api = make();
    const { deals } = await api.listDeals({ limit: 30 });
    expect(new Set(deals.map((d) => d.productType))).toEqual(new Set(['FLIGHT', 'HOTEL']));
    for (const d of deals) {
      expect(d.unitPrice.amountMinor).toBeLessThanOrEqual(d.reference.price.amountMinor * 0.901);
      expect((await api.getOffer(d.offerId)).offer.price.total).toEqual(d.price);
    }
    expect((await api.listDeals({ type: 'HOTEL' })).deals.every((d) => d.productType === 'HOTEL'));
  });

  it('yaz saatinde Berlin UTC+2, kışın UTC+1', async () => {
    const at = async (departureDate: string) =>
      (await make().searchFlights({ ...search, destination: 'BER', departureDate })).results[0]!
        .itinerary.arrivalLocal;
    expect(await at('2027-01-05')).toMatch(/\+01:00$/);
    expect(await at('2027-07-05')).toMatch(/\+02:00$/);
  });

  it('fiyatlar takvime göre değişir ve her bölgede en az üç tesis var', async () => {
    const api = make();
    const average = async (departureDate: string) => {
      const { results } = await api.searchFlights({ ...search, departureDate });
      return results.reduce((s, r) => s + r.price.total.amountMinor, 0) / results.length;
    };
    expect(await average('2027-07-16')).toBeGreaterThan(await average('2027-04-14'));
    const cheapest = async (checkIn: string, checkOut: string) =>
      (await api.searchHotels({ ...stay, regionCode: 'BJV', checkIn, checkOut })).hotels.find((h) =>
        h.hotel.name.startsWith('Yarımada'),
      )!.cheapestTotal.amountMinor;
    expect(await cheapest('2027-08-09', '2027-08-12')).toBeGreaterThan(
      1.5 * (await cheapest('2027-02-08', '2027-02-11')),
    );
    for (const r of HOTEL_REGIONS) {
      const { hotels } = await api.searchHotels({
        ...stay,
        regionCode: r.code,
        occupancy: { adults: 2 },
      });
      expect(hotels.length).toBeGreaterThanOrEqual(3);
    }
  });
});
