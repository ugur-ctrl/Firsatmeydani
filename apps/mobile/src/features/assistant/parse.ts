import type { Cabin } from '@firsatmeydani/api-client';
import { addDays, isValidDay, quickDates, todayTR, weekday, type Day } from '@/lib/dates';

/**
 * Kural tabanlı Türkçe ayrıştırıcı: serbest metinden arama ölçütlerini çıkarır. Ağ çağrısı ve yapay zekâ
 * modeli YOKTUR; metin cihazdan çıkmaz ve saklanmaz. Anlaşılmayan bölüm yok sayılır, tahmin yürütülmez;
 * eksik kalan bilgiyi dialog.ts sorar.
 */
export type Kind = 'flight' | 'hotel' | 'both';
export type Slot =
  'destination' | 'kind' | 'origin' | 'date' | 'nights' | 'people' | 'children' | 'ages' | 'cabin';

export interface Facts {
  kind?: Kind;
  origin?: string;
  destination?: string;
  date?: Day;
  /** Dönüş/çıkış günü (geceye dialog.ts çevirir) */
  endDate?: Day;
  /** 0 = tek yön */
  nights?: number;
  /** Toplam kişi (çocuklar dahil) */
  people?: number;
  adults?: number;
  childCount?: number;
  /** Çocuk var ama sayısı söylenmedi */
  hasChildren?: boolean;
  ages?: number[];
  cabin?: Cabin;
  roundTrip?: boolean;
  /** "Sadece uçuş" gibi: önceki seçimin yerine geçer, ona eklenmez */
  onlyKind?: boolean;
}

/** Türkçe harfleri sadeleştirir (Hermes'te tr-TR küçük harf desteğine güvenmez). */
export function fold(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[İIı]/g, 'i')
    .toLowerCase()
    .replace(/[âî]/g, (c) => (c === 'â' ? 'a' : 'i'))
    .replace(/[çğöşüû]/g, (c) => ({ ç: 'c', ğ: 'g', ö: 'o', ş: 's', ü: 'u', û: 'u' })[c] ?? c)
    .replace(/['’‘`´]/g, '');
}

const UNITS: Record<string, number> = {
  bir: 1,
  iki: 2,
  uc: 3,
  dort: 4,
  bes: 5,
  alti: 6,
  yedi: 7,
  sekiz: 8,
  dokuz: 9,
};
const TENS: Record<string, number> = { on: 10, yirmi: 20, otuz: 30 };

function wordsToNumbers(s: string): string {
  const out: string[] = [];
  const words = s.split(' ');
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (w in TENS) {
      const unit = UNITS[words[i + 1] ?? ''];
      if (unit) i += 1;
      out.push(String(TENS[w]! + (unit ?? 0)));
    } else out.push(w in UNITS ? String(UNITS[w]) : w);
  }
  return out.join(' ');
}

export function normalize(input: string): string {
  const s = fold(input)
    .replace(/(\d)\.(?=\d)/g, '$1/')
    .replace(/(\d)(?:\.|,)(?=\s|$)/g, '$1 ')
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3/$2/$1')
    .replace(/[–—→>-]/g, ' - ')
    .replace(/[^a-z0-9/ -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return wordsToNumbers(s);
}

/** Eşleşen bölümü aynı uzunlukta "|" ile kapatır: sıra korunur, aynı sayı iki kez kullanılmaz. */
class Text {
  constructor(public s: string) {}
  take(re: RegExp, fn: (m: RegExpExecArray) => boolean | void): void {
    const g = new RegExp(re.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = g.exec(this.s))) {
      if (fn(m) === false) continue;
      this.s =
        this.s.slice(0, m.index) + '|'.repeat(m[0].length) + this.s.slice(m.index + m[0].length);
    }
  }
  has(re: RegExp): boolean {
    let found = false;
    this.take(re, () => {
      found = true;
    });
    return found;
  }
}

const MONTHS = [
  'oca[kg]',
  'subat',
  'mart',
  'nisan',
  'mayis',
  'haziran',
  'temmuz',
  'agustos',
  'eylul',
  'ekim',
  'kasim',
  'arali[kg]',
];
/** Uygulamanın kendi tarih biçimindeki kısaltmalar da ("28 Ara 2026") okunur. */
const SHORT = ['oca', 'sub', 'mar', 'nis', 'may', 'haz', 'tem', 'agu', 'eyl', 'eki', 'kas', 'ara'];
const MONTH = `((?:${MONTHS.join('|')})\\w*|(?:${SHORT.join('|')})\\b)`;
const monthOf = (w: string) => SHORT.indexOf(w.slice(0, 3)) + 1;
const WEEKDAYS = ['pazar', 'pazartesi', 'sali', 'carsamba', 'persembe', 'cuma', 'cumartesi'];

const iso = (y: number, m: number, d: number): Day =>
  `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

interface Found {
  at: number;
  day: Day;
  /** İkinci tarih ilkinden önceye düşerse nasıl ileri alınır ("cuma – pazar", "28 Aralık – 3 Ocak"). */
  bump?: 'week' | 'year';
}

const nextYear = (day: Day): Day => `${Number(day.slice(0, 4)) + 1}${day.slice(4)}`;

function resolveDay(d: number, m: number, y: number | undefined, today: Day): Day | null {
  if (y !== undefined) return isValidDay(iso(y, m, d)) ? iso(y, m, d) : null;
  const year = Number(today.slice(0, 4));
  // Yıl söylenmediyse gelecekteki ilk geçerli gün (29 Şubat birkaç yıl sonra olabilir → aralık denetimi).
  for (let k = 0; k <= 4; k++) {
    const day = iso(year + k, m, d);
    if (isValidDay(day) && day >= today) return day;
  }
  return null;
}

function takeDates(t: Text, now: Date): Day[] {
  const today = todayTR(now);
  const found: Found[] = [];
  const push = (at: number, day: Day | null, bump?: Found['bump']) => {
    // Geçersiz gün ("31 Şubat") de tüketilir: sayısı başka bir yanıt sanılmasın.
    if (day) found.push({ at, day, bump });
  };

  t.take(new RegExp(`\\b(\\d{1,2}) (?:-|ile|ve) (\\d{1,2}) ${MONTH}(?: (20\\d{2}))?`), (m) => {
    const y = m[4] ? Number(m[4]) : undefined;
    const a = resolveDay(Number(m[1]), monthOf(m[3]!), y, today);
    const b = resolveDay(Number(m[2]), monthOf(m[3]!), y, today);
    if (!a || !b) return false;
    push(m.index, a);
    push(m.index + 1, b, 'year');
  });
  t.take(new RegExp(`\\b(\\d{1,2}) ${MONTH}(?: (20\\d{2}))?`), (m) => {
    const y = m[3] ? Number(m[3]) : undefined;
    return push(
      m.index,
      resolveDay(Number(m[1]), monthOf(m[2]!), y, today),
      y === undefined ? 'year' : undefined,
    );
  });
  t.take(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/, (m) => {
    const y = m[3] ? Number(m[3]) : undefined;
    return push(
      m.index,
      resolveDay(Number(m[1]), Number(m[2]), y, today),
      y === undefined ? 'year' : undefined,
    );
  });
  t.take(/\b(\d{1,3}) (gun|hafta) sonra\w*/, (m) =>
    push(m.index, addDays(today, Number(m[1]) * (m[2] === 'hafta' ? 7 : 1))),
  );
  t.take(/\b(?:(haftaya|gelecek|onumuzdeki) )?hafta ?sonu\w*/, (m) => {
    const start = quickDates(now).find((q) => q.id === 'haftasonu')!.start;
    return push(m.index, m[1] ? addDays(start, 7) : start);
  });
  t.take(
    /\b(?:(haftaya|gelecek hafta|onumuzdeki hafta) )?(pazartesi|cumartesi|carsamba|persembe|sali|cuma|pazar)(?:yi|ya|ye|dan|den|a|i)?\b(?: gunu\w*)?/,
    (m) => {
      const target = WEEKDAYS.indexOf(m[2]!);
      if (m[1]) {
        // Gelecek takvim haftası (Pazartesi başlangıçlı)
        const monday = addDays(today, 7 - ((weekday(today) + 6) % 7));
        return push(m.index, addDays(monday, (target + 6) % 7));
      }
      const ahead = (target - weekday(today) + 7) % 7 || 7;
      return push(m.index, addDays(today, ahead), 'week');
    },
  );
  t.take(/\b(?:haftaya|gelecek hafta|onumuzdeki hafta)\b/, (m) => push(m.index, addDays(today, 7)));
  t.take(/\bobur gun\w*/, (m) => push(m.index, addDays(today, 2)));
  t.take(/\byarin\w*/, (m) => push(m.index, addDays(today, 1)));
  t.take(/\bbugun\w*/, (m) => push(m.index, today));

  found.sort((a, b) => a.at - b.at);
  const [first, second] = found;
  if (first && second && second.day < first.day) {
    if (second.bump === 'week') while (second.day < first.day) second.day = addDays(second.day, 7);
    else if (second.bump === 'year') second.day = nextYear(second.day);
  }
  return found.slice(0, 2).map((f) => f.day);
}

const PLACES: [RegExp, string][] = (
  [
    ['sabiha gokcen', 'SAW'],
    ['istanbul', 'IST'],
    ['ankara', 'ESB'],
    ['esenboga', 'ESB'],
    ['izmir', 'ADB'],
    ['antalya', 'AYT'],
    ['dalaman', 'DLM'],
    ['fethiye', 'DLM'],
    ['bodrum', 'BJV'],
    ['trabzon', 'TZX'],
    ['berlin', 'BER'],
    ['amsterdam', 'AMS'],
    ['paris', 'CDG'],
    ['dubai', 'DXB'],
  ] as const
).map(([name, code]) => [
  new RegExp(
    `(?:\\b(kalkis|cikis|varis)\\w* )?\\b${name}(dan|den|tan|ten|daki|deki|ya|ye|yi|da|de|ta|te|nin|in|un|a|e|i|u)?\\b(?: (cikis|kalkis)\\w*)?`,
  ),
  code,
]);
const CODES = /\b(ist|saw|esb|adb|ayt|dlm|bjv|tzx|ber|ams|cdg|dxb)\b/;

function takePlaces(t: Text, asked: Slot | null, f: Facts): void {
  const found: { at: number; code: string; role: 'from' | 'to' | null }[] = [];
  for (const [re, code] of PLACES) {
    t.take(re, (m) => {
      const [, before, suffix, after] = m;
      const from =
        /^(dan|den|tan|ten)$/.test(suffix ?? '') || !!after || /^(kalkis|cikis)/.test(before ?? '');
      const to = before === 'varis' || /^(ya|ye|a|e|da|de|ta|te|daki|deki)$/.test(suffix ?? '');
      found.push({ at: m.index, code, role: from ? 'from' : to ? 'to' : null });
    });
  }
  t.take(CODES, (m) => {
    found.push({ at: m.index, code: m[1]!.toUpperCase(), role: null });
  });
  found.sort((a, b) => a.at - b.at);
  f.origin = found.find((p) => p.role === 'from')?.code;
  f.destination = found.find((p) => p.role === 'to')?.code;
  const bare = found.filter((p) => p.role === null).map((p) => p.code);
  if (bare.length >= 2 && !f.origin && !f.destination) {
    [f.origin, f.destination] = bare;
  } else if (bare[0]) {
    if (f.origin) f.destination ??= bare[0];
    else if (f.destination || asked === 'origin') f.origin = bare[0];
    else f.destination = bare[0];
  }
}

const numbers = (s: string) => (s.match(/\d+/g) ?? []).map(Number);

function takePeople(t: Text, asked: Slot | null, f: Facts): void {
  t.take(/\b(\d{1,2}) (?:yetiskin|buyuk)\w*/, (m) => {
    f.adults = Number(m[1]);
  });
  t.take(/\b(\d{1,2}) (?:kisi|yolcu)\w*/, (m) => {
    f.people = Number(m[1]);
  });
  if (t.has(/\b(?:tek basi\w*|tek kisi\w*|yalnizim|sadece ben)\b/)) f.people = 1;
  if (t.has(/\bikimiz\w*/)) f.people = 2;
  if (t.has(/\besim(?:le)?\b/) && f.people === undefined) f.adults ??= 2;

  let infants = 0;
  if (t.has(/\b(?:cocuksuz|(?:cocu[kg]|bebe[kg])\w* (?:yok|olmayacak|gelmiyor))\b/))
    f.childCount = 0;
  t.take(/\b(\d{1,2}) cocu[kg]\w*/, (m) => {
    f.childCount = Number(m[1]);
  });
  t.take(/\b(\d{1,2}) bebe[kg]\w*/, (m) => {
    infants = Number(m[1]);
  });
  t.take(/\bbebe[kg]\w*/, () => {
    infants ||= 1;
  });
  if (t.has(/\bcocuklar\w*/)) f.hasChildren = true;
  if (t.has(/\bcocu[kg]\w*/)) {
    // "Çocuk var" sayı bildirmez; "çocuğumla" tek çocuktur.
    if (t.has(/\bvar\b/)) f.hasChildren = true;
    else f.childCount ??= 1;
  }

  const ages: number[] = [];
  t.take(/((?:\b\d{1,2}(?: (?:ve|ile|-))? )+)yas\w*/, (m) => {
    ages.push(...numbers(m[1]!));
  });
  t.take(/\b(\d{1,2}) ayli[kg]\w*/, (m) => {
    // "1 bebek, 8 aylık": aynı bebek iki kez sayılmaz
    if (infants) infants -= 1;
    ages.push(Math.floor(Number(m[1]) / 12));
  });
  if (infants) {
    // Yaşı ayrıca söylenen bebek tekrar eklenmez ("1 bebek 1 yaşında")
    const known = ages.filter((a) => a <= 1).length;
    for (let i = known; i < infants; i++) ages.push(0);
    if (f.childCount !== undefined) f.childCount += infants;
  }
  if (asked === 'children') {
    if (t.has(/\b(?:yok|hayir)\b/)) f.childCount = 0;
    else if (t.has(/\b(?:var|evet)\b/) && !ages.length) f.hasChildren = true;
    t.take(/\b(\d{1,2}) tane\b/, (m) => {
      f.childCount = Number(m[1]);
    });
  }
  if ((asked === 'children' || asked === 'ages') && !ages.length && f.childCount === undefined) {
    t.take(/\b\d{1,2}\b/, (m) => {
      ages.push(Number(m[0]));
    });
  }
  if (ages.length) f.ages = ages;
}

export function parse(input: string, asked: Slot | null, now: Date = new Date()): Facts {
  const t = new Text(normalize(input));
  const f: Facts = {};

  if (
    t.has(/\b(?:tek yon\w*|tek gidis\w*|sadece gidis\w*|donus\w* (?:yok|istemiyorum)|donussuz)\b/)
  ) {
    f.nights = 0;
  }
  if (t.has(/\bgidis (?:- |ve )?(?:donus|gelis)\w*/)) {
    f.roundTrip = true;
  }

  const days = takeDates(t, now);
  if (days.length === 2) [f.date, f.endDate] = days;
  else if (days[0]) {
    if (asked === 'nights' || /\bdon(?:us|e|mek|uyor)\w*/.test(t.s)) f.endDate = days[0];
    else f.date = days[0];
  }

  t.take(/\b(\d{1,3}) gece\w*/, (m) => {
    f.nights = Number(m[1]);
  });
  t.take(/\b(\d{1,3}) (gun|hafta)\w*/, (m) => {
    f.nights ??= Number(m[1]) * (m[2] === 'hafta' ? 7 : 1);
  });

  takePeople(t, asked, f);

  if (t.has(/\bpremium\w*(?: ekonomi\w*)?/)) f.cabin = 'PREMIUM_ECONOMY';
  else if (t.has(/\b(?:business|biznis|bizinis)\w*/)) f.cabin = 'BUSINESS';
  else if (t.has(/\b(?:ekonomi|en ucuz)\w*/)) f.cabin = 'ECONOMY';
  else if (asked === 'cabin' && t.has(/\bfark ?etmez\b/)) f.cabin = 'ECONOMY';

  takePlaces(t, asked, f);

  const both = t.has(/\b(?:ikisi de|her ikisi\w*)\b/);
  const noHotel = t.has(/\bote[l]\w* (?:istemiyorum|gerekmez|gerekmiyor|yok|olmasin)\b/);
  const flight = t.has(/\b(?:ucus|ucak|ucag|ucma|ucac|bilet)\w*/);
  const hotel = t.has(/\b(?:otel|konakla|oda)\w*/);
  if (both || ((flight || f.roundTrip) && hotel)) f.kind = 'both';
  else if (noHotel || flight) f.kind = 'flight';
  else if (hotel) f.kind = 'hotel';
  if (f.kind && (noHotel || t.has(/\b(?:sadece|yalniz\w*)\b/))) f.onlyKind = true;

  // Sayı tek başına yazıldıysa sorulan soruya yanıttır.
  const rest = numbers(t.s);
  if (rest.length === 1) {
    const n = rest[0]!;
    if (asked === 'people' && f.people === undefined && f.adults === undefined) f.people = n;
    if (asked === 'nights' && f.nights === undefined && !f.endDate) f.nights = n;
    if (asked === 'date' && !f.date && n >= 1 && n <= 31) {
      const today = todayTR(now);
      for (let k = 0; k <= 62 && !f.date; k++) {
        const d = addDays(today, k);
        if (Number(d.slice(8)) === n) f.date = d;
      }
    }
  }

  for (const k of Object.keys(f) as (keyof Facts)[]) if (f[k] === undefined) delete f[k];
  return f;
}
