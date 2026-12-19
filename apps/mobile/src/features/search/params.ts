import type { Cabin, FlightSearchRequest, HotelSearchRequest } from '@firsatmeydani/api-client';
import type { RecentSearch } from '@/state/storage';

/** URL parametreleri (expo-router, web'de paylaşılabilir adres) ↔ API istek gövdesi. */
export type FlightParams = {
  origin: string;
  destination: string;
  date: string;
  adults: string;
  children: string;
  infants: string;
  cabin: string;
};

export type HotelParams = {
  region: string;
  checkIn: string;
  checkOut: string;
  adults: string;
  childAges: string;
};

const int = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : d;
};

const CABINS: Cabin[] = ['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS'];

export function flightRequestFromParams(p: Partial<FlightParams>): FlightSearchRequest {
  return {
    origin: (p.origin ?? '').toUpperCase(),
    destination: (p.destination ?? '').toUpperCase(),
    departureDate: p.date ?? '',
    cabin: CABINS.includes(p.cabin as Cabin) ? (p.cabin as Cabin) : 'ECONOMY',
    passengers: {
      adults: int(p.adults, 1),
      children: int(p.children, 0),
      infants: int(p.infants, 0),
    },
    sort: 'PRICE',
  };
}

export function hotelRequestFromParams(p: Partial<HotelParams>): HotelSearchRequest {
  const childAges = (p.childAges ?? '')
    .split(',')
    .filter((x) => x !== '')
    .map((x) => int(x, 0));
  return {
    regionCode: (p.region ?? '').toUpperCase(),
    checkIn: p.checkIn ?? '',
    checkOut: p.checkOut ?? '',
    occupancy: { adults: int(p.adults, 2), childAges },
    sort: 'PRICE',
  };
}

export function flightParams(r: Extract<RecentSearch, { kind: 'flight' }>): FlightParams {
  return {
    origin: r.origin,
    destination: r.destination,
    date: r.date,
    adults: String(r.adults),
    children: String(r.children),
    infants: String(r.infants),
    cabin: r.cabin,
  };
}

export function hotelParams(r: Extract<RecentSearch, { kind: 'hotel' }>): HotelParams {
  return {
    region: r.region,
    checkIn: r.checkIn,
    checkOut: r.checkOut,
    adults: String(r.adults),
    childAges: r.childAges.join(','),
  };
}
