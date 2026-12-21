import { cityOf } from '@/data/airports';
import { tr } from '@/i18n/tr';
import { formatDay, formatDayRange } from '@/lib/format';
import type { RecentSearch } from '@/state/storage';

/** Son arama düğmesinin tek satırlık metni. */
export function describeSearch(r: RecentSearch): string {
  if (r.kind === 'flight') {
    const pax = r.adults + r.children + r.infants;
    return `${cityOf(r.origin)} → ${cityOf(r.destination)} · ${formatDay(r.date, { short: true })} · ${tr.common.passengers(pax)}`;
  }
  const guests = r.adults + r.childAges.length;
  return `${tr.search.recentHotel(cityOf(r.region))} · ${formatDayRange(r.checkIn, r.checkOut, { short: true })} · ${tr.common.people(guests)}`;
}
