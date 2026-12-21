import type { Cabin } from '@firsatmeydani/api-client';
import { cityOf, HOTEL_REGIONS } from '@/data/airports';
import { tr } from '@/i18n/tr';
import { addDays, daysBetween, todayTR, type Day } from '@/lib/dates';
import { formatDay, formatDayRange } from '@/lib/format';
import { paxTypeForAge } from '@/lib/pax';
import { CABIN_LABEL } from '@/lib/terms';
import type { RecentSearch } from '@/state/storage';
import { fold, parse, type Facts, type Kind, type Slot } from './parse';

export interface Draft {
  kind?: Kind;
  origin?: string;
  destination?: string;
  date?: Day;
  /** 0 = tek yön */
  nights?: number;
  people?: number;
  adults?: number;
  childCount?: number;
  hasChildren?: boolean;
  ages?: number[];
  cabin?: Cabin;
}

export interface Message {
  id: number;
  from: 'bot' | 'user';
  text: string;
}

export interface Dialog {
  draft: Draft;
  /** Yanıtı beklenen soru; onay ve sonuç aşamasında null */
  asked: Slot | null;
  phase: 'ask' | 'confirm' | 'done';
  messages: Message[];
  searches: RecentSearch[];
}

const MAX_FLIGHT_DAYS = 330;
const MAX_HOTEL_DAYS = 365;

const wantsFlight = (d: Draft) => d.kind === 'flight' || d.kind === 'both';
const wantsHotel = (d: Draft) => d.kind === 'hotel' || d.kind === 'both';
/** Sabiha Gökçen'e uçan da İstanbul otellerini arar. */
const hotelRegion = (code: string) => (code === 'SAW' ? 'IST' : code);

/** Gereken ilk eksik bilgi; hepsi tamamsa null. */
export function nextSlot(d: Draft): Slot | null {
  if (!d.destination) return 'destination';
  if (!d.kind) return 'kind';
  if (wantsFlight(d) && !d.origin) return 'origin';
  if (!d.date) return 'date';
  if (d.nights === undefined) return 'nights';
  if (d.people === undefined && d.adults === undefined) return 'people';
  if (d.childCount === undefined) return d.hasChildren ? 'ages' : 'children';
  if (d.childCount > (d.ages?.length ?? 0)) return 'ages';
  if (wantsFlight(d) && !d.cabin) return 'cabin';
  return null;
}

export const adultsOf = (d: Draft) => d.adults ?? (d.people ?? 1) - (d.childCount ?? 0);

/** Yalnız sorulan/düzeltilen bilgiyi siler. */
export function clearSlot(d: Draft, slot: Slot): Draft {
  const next = { ...d };
  if (slot === 'people') {
    delete next.people;
    delete next.adults;
  }
  if (slot === 'people' || slot === 'children' || slot === 'ages') {
    delete next.childCount;
    delete next.hasChildren;
    delete next.ages;
  } else delete next[slot as Exclude<Slot, 'people' | 'children' | 'ages'>];
  return next;
}

export function merge(d: Draft, f: Facts): Draft {
  const next: Draft = { ...d };
  // Tür zaten belliyse sonradan söylenen tür eklenir ("otel de olsun"); "sadece uçuş" yerine geçer.
  if (f.kind) next.kind = d.kind && d.kind !== f.kind && !f.onlyKind ? 'both' : f.kind;
  if (f.origin) next.origin = f.origin;
  if (f.destination) next.destination = f.destination;
  if (f.cabin) next.cabin = f.cabin;
  // Kalkış yeri veya kabin söyleyen uçuş arıyordur.
  if (!next.kind && (f.origin || f.cabin || f.roundTrip || f.nights === 0)) next.kind = 'flight';
  if (next.kind === 'hotel' && (f.origin || f.cabin)) next.kind = 'both';

  if (f.date) next.date = f.date;
  if (f.roundTrip && next.nights === 0) delete next.nights;
  if (f.nights !== undefined) next.nights = f.nights;
  if (f.endDate && next.date) next.nights = daysBetween(next.date, f.endDate);

  if (f.people !== undefined) {
    next.people = f.people;
    delete next.adults;
  }
  if (f.adults !== undefined) {
    next.adults = f.adults;
    delete next.people;
  }
  if (f.hasChildren && !next.childCount) {
    delete next.childCount;
    next.hasChildren = true;
  }
  if (f.childCount !== undefined) {
    next.childCount = f.childCount;
    if (f.childCount !== next.ages?.length) delete next.ages;
  }
  if (f.ages) {
    next.ages = f.ages;
    // Aynı iletide sayı da verildiyse eksik yaş sorulur; yoksa sayı yaşlardan gelir.
    next.childCount = Math.max(f.childCount ?? 0, f.ages.length);
    if (f.childCount === undefined && d.childCount && d.childCount > f.ages.length)
      next.childCount = d.childCount;
  }
  // "2 yetişkin" veya "1 kişi" çocuk olmadığını da söyler; "2 kişi" söylemez.
  if (next.childCount === undefined && !next.hasChildren && (next.adults || next.people === 1))
    next.childCount = 0;
  return next;
}

/** Uçuşta 12 yaş ve üzeri çocuk yetişkin yolcudur (sözleşme: ADT 12+, CHD 2–11, INF 0–1). */
export function flightPax(d: Draft): { adults: number; children: number; infants: number } {
  const types = (d.ages ?? []).map(paxTypeForAge);
  return {
    adults: adultsOf(d) + types.filter((t) => t === 'ADT').length,
    children: types.filter((t) => t === 'CHD').length,
    infants: types.filter((t) => t === 'INF').length,
  };
}

/** Sözleşme sınırlarını uygular: geçersiz bilgi silinir (yeniden sorulur) ve nedeni söylenir. */
export function check(input: Draft, today: Day): { draft: Draft; problems: string[] } {
  let d = input;
  const problems: string[] = [];
  const drop = (slot: Slot, text: string) => {
    d = clearSlot(d, slot);
    problems.push(text);
  };

  if (wantsHotel(d) && d.destination) {
    const region = hotelRegion(d.destination);
    if (!HOTEL_REGIONS.some((r) => r.code === region)) {
      const text = tr.assistant.noHotelRegion(cityOf(d.destination));
      if (d.kind === 'both') {
        d = { ...d, kind: 'flight' };
        problems.push(`${text} ${tr.assistant.flightOnly}`);
      } else drop('destination', text);
    }
  }
  if (wantsFlight(d) && d.origin && d.destination && cityOf(d.origin) === cityOf(d.destination)) {
    drop('origin', tr.assistant.sameCity);
  }

  const maxDays = wantsFlight(d) ? MAX_FLIGHT_DAYS : MAX_HOTEL_DAYS;
  if (d.date && d.date < today) drop('date', tr.assistant.pastDate);
  else if (d.date && d.date > addDays(today, maxDays))
    drop('date', tr.assistant.farDate(formatDay(addDays(today, maxDays))));

  if (d.nights !== undefined && d.kind) {
    if (d.nights < 0) drop('nights', tr.assistant.returnBeforeStart);
    else if (wantsHotel(d) && d.nights === 0) drop('nights', tr.assistant.hotelNeedsNight);
    else if (wantsHotel(d) && d.nights > 30) drop('nights', tr.search.errMaxNights);
    else if (
      wantsFlight(d) &&
      d.date &&
      addDays(d.date, d.nights) > addDays(today, MAX_FLIGHT_DAYS)
    )
      drop('nights', tr.assistant.farDate(formatDay(addDays(today, MAX_FLIGHT_DAYS))));
  }

  if (d.ages?.some((a) => a > 17)) drop('ages', tr.assistant.ageLimit);
  const known = (d.people !== undefined || d.adults !== undefined) && d.childCount !== undefined;
  if (known && adultsOf(d) < 1) drop('people', tr.assistant.needAdult);
  else if (known && d.kind && d.childCount! <= (d.ages?.length ?? 0)) {
    const p = flightPax(d);
    if (wantsHotel(d) && (adultsOf(d) > 4 || d.childCount! > 4))
      drop('people', tr.assistant.hotelLimit);
    else if (wantsFlight(d) && p.adults + p.children > 9) drop('people', tr.assistant.flightLimit);
    else if ((wantsFlight(d) ? p.infants > p.adults : false) || infantsOf(d) > adultsOf(d))
      drop('people', tr.assistant.infantLimit);
  }
  return { draft: d, problems };
}

const infantsOf = (d: Draft) => (d.ages ?? []).filter((a) => a <= 1).length;

export function question(slot: Slot, d: Draft): string {
  const q = tr.assistant.ask;
  if (slot === 'nights') return wantsFlight(d) && !wantsHotel(d) ? q.nightsFlight : q.nightsHotel;
  if (slot === 'date') return wantsFlight(d) ? q.dateFlight : q.dateHotel;
  if (slot === 'ages') return d.childCount ? q.agesOf(d.childCount) : q.ages;
  return q[slot];
}

/** Aramadan önce gösterilen tek satırlık özet. */
export function summary(d: Draft): string {
  const route = wantsFlight(d)
    ? `${cityOf(d.origin!)} → ${cityOf(d.destination!)}`
    : cityOf(d.destination!);
  const kids = d.ages ?? [];
  return [
    `${tr.assistant.kind[d.kind!]}: ${route}`,
    d.nights
      ? `${formatDayRange(d.date!, addDays(d.date!, d.nights))} (${tr.common.nights(d.nights)})`
      : `${formatDay(d.date!)}, ${tr.common.oneWay}`,
    tr.common.adults(adultsOf(d)) + (kids.length ? tr.results.childAgesText(kids) : ''),
    ...(wantsFlight(d) ? [CABIN_LABEL[d.cabin!]!] : []),
  ].join(' · ');
}

/** API yalnız tek yön uçuş arar: gidiş, dönüş ve otel ayrı aramalardır. */
export function toSearches(d: Draft, savedAt: string): RecentSearch[] {
  const out: RecentSearch[] = [];
  const end = addDays(d.date!, d.nights!);
  if (wantsFlight(d)) {
    const base = { kind: 'flight' as const, ...flightPax(d), cabin: d.cabin!, savedAt };
    out.push({ ...base, origin: d.origin!, destination: d.destination!, date: d.date! });
    if (d.nights) out.push({ ...base, origin: d.destination!, destination: d.origin!, date: end });
  }
  if (wantsHotel(d)) {
    out.push({
      kind: 'hotel',
      region: hotelRegion(d.destination!),
      checkIn: d.date!,
      checkOut: end,
      adults: adultsOf(d),
      childAges: d.ages ?? [],
      savedAt,
    });
  }
  return out;
}

const say = (s: Dialog, from: Message['from'], text: string): Dialog => ({
  ...s,
  messages: [...s.messages, { id: s.messages.length + 1, from, text }],
});

export function start(): Dialog {
  const empty: Dialog = {
    draft: {},
    asked: 'destination',
    phase: 'ask',
    messages: [],
    searches: [],
  };
  return say(empty, 'bot', tr.assistant.ask.destination);
}

function proceed(s: Dialog, notes: string[]): Dialog {
  const asked = nextSlot(s.draft);
  const text = asked ? question(asked, s.draft) : tr.assistant.confirm(summary(s.draft));
  return {
    ...say(s, 'bot', [...notes, text].join('\n')),
    asked,
    phase: asked ? 'ask' : 'confirm',
    searches: [],
  };
}

function runSearch(s: Dialog, now: Date): Dialog {
  // Sohbet gece yarısını aşmış olabilir: tarih yeniden denetlenir.
  const { draft, problems } = check(s.draft, todayTR(now));
  if (problems.length) return proceed({ ...s, draft }, problems);
  const searches = toSearches(draft, now.toISOString());
  return {
    ...say(s, 'bot', searches.length > 1 ? tr.assistant.readyMany : tr.assistant.readyOne),
    phase: 'done',
    asked: null,
    searches,
  };
}

const RESET = /^(bastan|yeniden|yeni arama|sifirla)/;
const YES = /^(evet|tamam|olur|ara|uygun|dogru|onayla\w*|aynen)( ara)?$/;

/** Kullanıcı iletisi → yeni durum. Yan etkisiz; ekran yalnız sonucu çizer. */
export function send(s: Dialog, input: string, now: Date = new Date()): Dialog {
  const text = input.trim();
  if (!text) return s;
  const plain = fold(text)
    .replace(/[^a-z0-9 ]/g, '')
    .trim();
  if (RESET.test(plain)) return start();
  const next = say(s, 'user', text);
  if (s.phase === 'confirm' && YES.test(plain)) return runSearch(next, now);

  const facts = parse(text, s.asked, now);
  if (Object.keys(facts).length === 0) {
    const place = s.asked === 'destination' || s.asked === 'origin';
    const hint = place ? tr.assistant.unknownPlace : tr.assistant.notUnderstood;
    if (!s.asked) return say(next, 'bot', tr.assistant.notUnderstoodEdit);
    return say(next, 'bot', `${hint}\n${question(s.asked, s.draft)}`);
  }
  const { draft, problems } = check(merge(s.draft, facts), todayTR(now));
  // Söylenen başka bilgiler alındı ama sorulan yer listede yoksa nedeni belirtilir.
  if (s.asked === 'destination' && !draft.destination && !problems.length)
    problems.push(tr.assistant.unknownPlace);
  return proceed({ ...next, draft }, problems);
}

/** Özetteki "değiştir" düğmeleri: yalnız o bilgiyi yeniden sorar. */
export function edit(s: Dialog, slot: Slot): Dialog {
  return proceed({ ...s, draft: clearSlot(s.draft, slot) }, []);
}

/** Özet aşamasında değiştirilebilecek bilgiler. */
export function editableSlots(d: Draft): Slot[] {
  return [
    'destination',
    ...(wantsFlight(d) ? (['origin'] as const) : []),
    'date',
    'nights',
    'people',
    ...(wantsFlight(d) ? (['cabin'] as const) : []),
    'kind',
  ];
}

export function quickReplies(s: Dialog): readonly string[] {
  const o = tr.assistant.options;
  switch (s.asked) {
    case 'destination':
      return o.places;
    case 'origin':
      return o.origins.filter((c) => c !== cityOf(s.draft.destination ?? ''));
    case 'kind':
      return o.kind;
    case 'date':
      return o.date;
    case 'nights':
      return wantsHotel(s.draft) ? o.nights : [o.oneWay, ...o.nights];
    case 'people':
      return o.people;
    case 'children':
      return o.children;
    case 'cabin':
      return o.cabin;
    default:
      return [];
  }
}
