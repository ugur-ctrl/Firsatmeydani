import { tr } from '@/i18n/tr';
import { TR_OFFSET_MS } from './format';

/** YYYY-MM-DD takvim günü (Türkiye saatine göre). */
export type Day = string;

const pad = (n: number) => String(n).padStart(2, '0');

function toDay(d: Date): Day {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function parseDay(day: Day): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}

/** Türkiye saatine göre bugünün takvim günü. */
export function todayTR(now: Date = new Date()): Day {
  return toDay(new Date(now.getTime() + TR_OFFSET_MS));
}

export function addDays(day: Day, n: number): Day {
  const d = parseDay(day);
  d.setUTCDate(d.getUTCDate() + n);
  return toDay(d);
}

export function daysBetween(from: Day, to: Day): number {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86_400_000);
}

/** 0 = Pazar … 6 = Cumartesi */
export function weekday(day: Day): number {
  return parseDay(day).getUTCDay();
}

export function isValidDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  return toDay(parseDay(day)) === day;
}

export interface QuickDate {
  id: string;
  label: string;
  /** Uçuşta kalkış, otelde giriş günü */
  start: Day;
  /** Otelde önerilen çıkış günü */
  end: Day;
}

/**
 * Hızlı tarih seçenekleri (Türkiye saatine göre).
 * "Bu hafta sonu": bugün Cuma/Cumartesi/Pazar ise bu hafta sonu (bugünden), değilse gelecek Cuma.
 * Otelde hafta sonu Cuma girişli 2 gece (Pazar çıkış); Cumartesi/Pazar ise bugünden Pazartesi'ye.
 */
export function quickDates(now: Date = new Date()): QuickDate[] {
  const today = todayTR(now);
  const wd = weekday(today);
  let weekendStart: Day;
  if (wd === 5 || wd === 6 || wd === 0) weekendStart = today;
  else weekendStart = addDays(today, 5 - wd);
  const weekendEnd = wd === 0 ? addDays(today, 1) : addDays(weekendStart, 2);
  return [
    { id: 'bugun', label: tr.time.quick.bugun!, start: today, end: addDays(today, 1) },
    { id: 'yarin', label: tr.time.quick.yarin!, start: addDays(today, 1), end: addDays(today, 2) },
    { id: 'haftasonu', label: tr.time.quick.haftasonu!, start: weekendStart, end: weekendEnd },
    { id: '7gun', label: tr.time.quick['7gun']!, start: addDays(today, 7), end: addDays(today, 9) },
    {
      id: '14gun',
      label: tr.time.quick['14gun']!,
      start: addDays(today, 14),
      end: addDays(today, 16),
    },
    {
      id: '30gun',
      label: tr.time.quick['30gun']!,
      start: addDays(today, 30),
      end: addDays(today, 33),
    },
  ];
}

/** Ay görünümü için günler (Pazartesi başlangıçlı hafta); ay dışı hücreler null. */
export function monthGrid(year: number, month0: number): (Day | null)[] {
  const first = new Date(Date.UTC(year, month0, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  const cells: (Day | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(toDay(new Date(Date.UTC(year, month0, d))));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export const MONTHS_TR = tr.time.months;
export const WEEKDAYS_TR_SHORT = tr.time.weekdaysShort;
