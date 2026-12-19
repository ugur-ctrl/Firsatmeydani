import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import {
  DEFAULT_FLIGHT_FILTERS,
  DEFAULT_HOTEL_FILTERS,
  applyFlightFilters,
  applyHotelFilters,
  type FlightFilters,
  type HotelFilters,
} from '@/features/filters/filters';
import { tr } from '@/i18n/tr';
import { flight, hotelGroup, room } from '@/test/fixtures';
import { FlightFilterPanel, HotelFilterPanel } from '../filters';

const flights = [
  flight({ total: 150000, stops: 0, checkedKg: 20, dep: '2027-01-15T07:00:00+03:00' }),
  flight({ total: 120000, stops: 1, dep: '2027-01-15T19:30:00+03:00' }),
  flight({ total: 300000, stops: 0, dep: '2027-01-15T13:00:00+03:00' }),
];

function FlightHarness({ spy }: { spy: (f: FlightFilters) => void }) {
  const [f, setF] = useState(DEFAULT_FLIGHT_FILTERS);
  const shown = applyFlightFilters(flights, f);
  return (
    <FlightFilterPanel
      value={f}
      onChange={(n) => {
        spy(n);
        setF(n);
      }}
      totals={flights.map((x) => x.price.total.amountMinor)}
      resultCount={shown.length}
    />
  );
}

describe('FlightFilterPanel', () => {
  it('aktarmasız + bagaj seçimi sonuç sayısını günceller, temizle sıfırlar', async () => {
    const spy = jest.fn();
    await render(<FlightHarness spy={spy} />);
    expect(screen.getByTestId('sonuc-sayisi')).toHaveTextContent(tr.filters.resultCount(3));
    expect(screen.queryByTestId('filtre-temizle')).toBeNull();

    await fireEvent.press(screen.getByTestId('filtre-aktarmasiz'));
    expect(screen.getByTestId('sonuc-sayisi')).toHaveTextContent(tr.filters.resultCount(2));
    expect(screen.getByTestId('filtre-aktarmasiz')).toBeChecked();

    await fireEvent.press(screen.getByTestId('filtre-bagaj'));
    expect(screen.getByTestId('sonuc-sayisi')).toHaveTextContent(tr.filters.resultCount(1));

    await fireEvent.press(screen.getByTestId('filtre-temizle'));
    expect(spy).toHaveBeenLastCalledWith(DEFAULT_FLIGHT_FILTERS);
    expect(screen.getByTestId('sonuc-sayisi')).toHaveTextContent(tr.filters.resultCount(3));
  });

  it('kalkış saati dilimi ve fiyat üst sınırı uygular', async () => {
    await render(<FlightHarness spy={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('filtre-saat-aksam'));
    expect(screen.getByTestId('sonuc-sayisi')).toHaveTextContent(tr.filters.resultCount(1));
    await fireEvent.press(screen.getByTestId('filtre-saat-aksam'));
    const priceChips = screen.getAllByTestId(/^fiyat-ust-/);
    expect(priceChips.length).toBeGreaterThan(0);
    await fireEvent.press(priceChips[0]!);
    const n = Number(/fiyat-ust-(\d+)/.exec(priceChips[0]!.props.testID)![1]);
    const expected = flights.filter((x) => x.price.total.amountMinor <= n).length;
    expect(screen.getByTestId('sonuc-sayisi')).toHaveTextContent(tr.filters.resultCount(expected));
  });
});

const groups = [
  hotelGroup(5, [room({ total: 2000000, board: 'ALL_INCLUSIVE' })]),
  hotelGroup(3, [
    room({
      total: 600000,
      board: 'ROOM_ONLY',
      refundability: 'NON_REFUNDABLE',
      freeUntil: null,
      penalty: 100,
    }),
  ]),
  hotelGroup(4, [room({ total: 900000 })]),
];

function HotelHarness() {
  const [f, setF] = useState<HotelFilters>(DEFAULT_HOTEL_FILTERS);
  return (
    <HotelFilterPanel
      value={f}
      onChange={setF}
      totals={groups.map((g) => g.cheapestTotal.amountMinor)}
      resultCount={applyHotelFilters(groups, f).length}
    />
  );
}

describe('HotelFilterPanel', () => {
  it('yıldız, pansiyon ve iptal koşulu filtreleri', async () => {
    await render(<HotelHarness />);
    expect(screen.getByTestId('sonuc-sayisi')).toHaveTextContent(tr.filters.hotelCount(3));
    await fireEvent.press(screen.getByTestId('filtre-yildiz-5'));
    expect(screen.getByTestId('sonuc-sayisi')).toHaveTextContent(tr.filters.hotelCount(1));
    await fireEvent.press(screen.getByTestId('filtre-yildiz-5'));
    await fireEvent.press(screen.getByTestId('filtre-pansiyon-ROOM_ONLY'));
    expect(screen.getByTestId('sonuc-sayisi')).toHaveTextContent(tr.filters.hotelCount(1));
    await fireEvent.press(screen.getByTestId('filtre-temizle'));
    await fireEvent.press(screen.getByTestId('filtre-iptal-FREE'));
    expect(screen.getByTestId('sonuc-sayisi')).toHaveTextContent(tr.filters.hotelCount(2));
  });
});
