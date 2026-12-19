import { flight, hotelGroup, room } from '@/test/fixtures';
import {
  DEFAULT_FLIGHT_FILTERS,
  DEFAULT_HOTEL_FILTERS,
  applyFlightFilters,
  applyHotelFilters,
  bandOf,
  cancellationKind,
  priceThresholds,
} from './filters';

describe('uçuş filtreleri', () => {
  const direct = flight({
    stops: 0,
    checkedKg: 20,
    dep: '2027-01-15T07:00:00+03:00',
    total: 200000,
  });
  const oneStop = flight({ stops: 1, dep: '2027-01-15T13:00:00+03:00', total: 150000 });
  const night = flight({
    stops: 2,
    checkedKg: 15,
    dep: '2027-01-15T00:50:00+03:00',
    total: 300000,
  });
  const all = [direct, oneStop, night];

  it('aktarma', () => {
    expect(applyFlightFilters(all, { ...DEFAULT_FLIGHT_FILTERS, maxStops: 0 })).toEqual([direct]);
    expect(applyFlightFilters(all, { ...DEFAULT_FLIGHT_FILTERS, maxStops: 1 })).toEqual([
      direct,
      oneStop,
    ]);
  });
  it('bagaj', () => {
    expect(
      applyFlightFilters(all, { ...DEFAULT_FLIGHT_FILTERS, checkedBaggageOnly: true }),
    ).toEqual([direct, night]);
  });
  it('saat (yerel kalkış saatine göre)', () => {
    expect(bandOf('2027-01-15T00:50:00+03:00')).toBe('gece');
    expect(
      applyFlightFilters(all, { ...DEFAULT_FLIGHT_FILTERS, departureBands: ['sabah', 'ogle'] }),
    ).toEqual([direct, oneStop]);
  });
  it('fiyat (toplam, kuruş)', () => {
    expect(applyFlightFilters(all, { ...DEFAULT_FLIGHT_FILTERS, maxTotalMinor: 200000 })).toEqual([
      direct,
      oneStop,
    ]);
  });
  it('filtre yokken hepsi', () => {
    expect(applyFlightFilters(all, DEFAULT_FLIGHT_FILTERS)).toHaveLength(3);
  });
});

describe('otel filtreleri', () => {
  const free = room({ total: 900000, board: 'BED_AND_BREAKFAST' });
  const nonRef = room({
    total: 700000,
    board: 'ROOM_ONLY',
    refundability: 'NON_REFUNDABLE',
    freeUntil: null,
    penalty: 100,
  });
  const partial = room({
    total: 1500000,
    board: 'ALL_INCLUSIVE',
    refundability: 'PARTIALLY_REFUNDABLE',
    freeUntil: null,
    penalty: 50,
  });
  const g5 = hotelGroup(5, [nonRef, free, partial]);
  const g3 = hotelGroup(3, [room({ total: 400000 })]);

  it('iptal koşulu sınıflandırması', () => {
    expect(cancellationKind(free)).toBe('FREE');
    expect(cancellationKind(nonRef)).toBe('NON_REFUNDABLE');
    expect(cancellationKind(partial)).toBe('PARTIAL');
  });
  it('yıldız', () => {
    expect(
      applyHotelFilters([g5, g3], { ...DEFAULT_HOTEL_FILTERS, stars: [5] }).map(
        (g) => g.hotel.stars,
      ),
    ).toEqual([5]);
  });
  it('pansiyon ve iptal tesis içindeki odaları eler; en ucuz yeniden hesaplanır', () => {
    const [g] = applyHotelFilters([g5], {
      ...DEFAULT_HOTEL_FILTERS,
      cancellation: ['FREE', 'PARTIAL'],
    });
    expect(g!.offers).toEqual([free, partial]);
    expect(g!.cheapestTotal.amountMinor).toBe(900000);
    const [h] = applyHotelFilters([g5], { ...DEFAULT_HOTEL_FILTERS, boards: ['ALL_INCLUSIVE'] });
    expect(h!.offers).toEqual([partial]);
  });
  it('fiyat; odası kalmayan tesis gizlenir', () => {
    const r = applyHotelFilters([g5, g3], { ...DEFAULT_HOTEL_FILTERS, maxTotalMinor: 500000 });
    expect(r.map((g) => g.hotel.stars)).toEqual([3]);
  });
});

describe('fiyat eşikleri', () => {
  it('aralıktan yuvarlak eşikler üretir', () => {
    expect(priceThresholds([145340, 200000, 410000])).toEqual([220000, 280000, 350000]);
    expect(priceThresholds([100000])).toEqual([]);
  });
});
