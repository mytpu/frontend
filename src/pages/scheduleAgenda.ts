import { academicWeekdays, type AcademicData } from '../api/academic.ts';
import type { AgendaData, Pair, ScheduleDay } from '../api/types.ts';

type AcademicScheduleItem = Extract<AcademicData, { resource: 'schedule' }>['items'][number];

/** Звонковая сетка ТПУ: номер пары определяется по времени начала, поэтому не зависит от порядка записей. */
export const PAIR_SLOTS = [
  { number: 1, start: '08:30', end: '10:05' },
  { number: 2, start: '10:25', end: '12:00' },
  { number: 3, start: '12:40', end: '14:15' },
  { number: 4, start: '14:35', end: '16:10' },
  { number: 5, start: '16:30', end: '18:05' },
  { number: 6, start: '18:25', end: '20:00' },
  { number: 7, start: '20:20', end: '21:55' },
] as const;

const SLOT_BY_START = new Map<string, (typeof PAIR_SLOTS)[number]>(
  PAIR_SLOTS.map((slot) => [slot.start, slot]),
);

/** Номер пары по звонковой сетке ТПУ; у нестандартного времени номера нет. */
export function pairNumberFor(start: string): number | null {
  return SLOT_BY_START.get(start)?.number ?? null;
}

/**
 * Номер пары для слота: точное совпадение со звонковой сеткой, иначе ближайшая пара.
 * В живом расписании ТПУ время бывает сдвинуто (5-я пара в 16:10–17:45 вместо 16:30–18:05),
 * но это всё ещё 5-я пара, а не «пара без номера».
 */
export function groupPairNumberFor(start: string): number | null {
  const exact = pairNumberFor(start);
  if (exact !== null) return exact;
  const minutes = start.split(':').map(Number);
  if (minutes.length !== 2 || minutes.some((value) => !Number.isFinite(value))) return null;
  const at = minutes[0]! * 60 + minutes[1]!;
  let closest: { number: number; distance: number } | null = null;
  for (const slot of PAIR_SLOTS) {
    const slotStart = slot.start.split(':').map(Number);
    const distance = Math.abs(slotStart[0]! * 60 + slotStart[1]! - at);
    if (distance <= 60 && (closest === null || distance < closest.distance)) {
      closest = { number: slot.number, distance };
    }
  }
  return closest?.number ?? null;
}

export interface ScheduleGroup {
  id: string;
  start: string;
  end: string;
  number: number | null;
  pairs: Pair[];
}

export type ScheduleGap =
  | { kind: 'break'; minutes: number }
  | { kind: 'window'; numbers: number[]; minutes: number };

/**
 * Собирает пары в слоты по времени. Несколько дисциплин в один слот — это сдвоенная пара:
 * отдельной строкой её показывать нельзя, иначе перемена между ней и следующей парой станет отрицательной.
 */
export function groupSchedule(pairs: Pair[]): ScheduleGroup[] {
  const groups: ScheduleGroup[] = [];
  const sorted = [...pairs].sort(
    (left, right) => left.start.localeCompare(right.start) || left.end.localeCompare(right.end),
  );

  for (const pair of sorted) {
    const last = groups.at(-1);
    if (last && last.start === pair.start && last.end === pair.end) {
      last.pairs.push(pair);
      continue;
    }
    groups.push({
      id: `${pair.start}-${pair.end}`,
      start: pair.start,
      end: pair.end,
      number: groupPairNumberFor(pair.start),
      pairs: [pair],
    });
  }
  return groups;
}

function clockMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Перемена или окно между соседними слотами. Перерыв никогда не бывает отрицательным. */
export function gapBetweenGroups(previous: ScheduleGroup, next: ScheduleGroup): ScheduleGap | null {
  const minutes = Math.max(0, clockMinutes(next.start) - clockMinutes(previous.end));
  const numbers = previous.number !== null && next.number !== null
    ? PAIR_SLOTS.filter((slot) => slot.number > previous.number! && slot.number < next.number!).map((slot) => slot.number)
    : [];

  if (numbers.length > 0) return { kind: 'window', numbers, minutes };
  if (minutes > 0) return { kind: 'break', minutes };
  return null;
}

const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const MONTHS = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function mondayOf(date: Date): Date {
  const day = startOfDay(date);
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return day;
}

function isoDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Преобразует плоский список учебных пар в календарь ПН–ВС с учётом сдвига недель `offset`. */
export function academicToAgenda(items: AcademicScheduleItem[], offset = 0, now = new Date()): AgendaData {
  const monday = mondayOf(now);
  monday.setDate(monday.getDate() + offset * 7);
  const todayIso = isoDate(now);

  const byWeekday = new Map<string, Pair[]>();
  items.forEach((item, index) => {
    const list = byWeekday.get(item.dayOfWeek) ?? [];
    list.push({
      id: `tpu-${index}-${item.start}`,
      start: item.start,
      end: item.end,
      subject: item.subject,
      room: item.room,
      ...(item.building?.trim() ? { building: item.building.trim() } : {}),
      ...(item.kind?.trim() ? { kind: item.kind.trim() } : {}),
      ...(item.teacher?.trim() ? { teacher: item.teacher.trim() } : {}),
    });
    byWeekday.set(item.dayOfWeek, list);
  });

  const days: ScheduleDay[] = academicWeekdays.map((weekday, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    const iso = isoDate(date);
    const pairs = [...(byWeekday.get(weekday) ?? [])].sort((a, b) => a.start.localeCompare(b.start));
    return {
      iso,
      weekday: WEEKDAYS[date.getDay()],
      dateLabel: `${date.getDate()} ${MONTHS[date.getMonth()]}`,
      pairs,
      isToday: iso === todayIso,
    };
  });

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const sameMonth = monday.getMonth() === sunday.getMonth();
  const weekLabel = sameMonth
    ? `${monday.getDate()}–${sunday.getDate()} ${MONTHS[sunday.getMonth()]}`
    : `${monday.getDate()} ${MONTHS[monday.getMonth()]} – ${sunday.getDate()} ${MONTHS[sunday.getMonth()]}`;

  return { weekLabel, offset, days };
}

export interface CalendarCell {
  iso: string;
  day: number;
  inMonth: boolean;
  weekStartIso: string;
}

export function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function mondayIso(iso: string): string {
  const date = parseIso(iso);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return isoDate(date);
}

/** Понедельник выбранной недели относительно текущей. */
export function weekMondayIso(offset = 0, now = new Date()): string {
  const monday = mondayOf(now);
  monday.setDate(monday.getDate() + offset * 7);
  return isoDate(monday);
}

/** День недели в интерфейсе: 0 — понедельник, 6 — воскресенье. */
export function weekdayIndexOf(iso: string): number {
  return (parseIso(iso).getDay() + 6) % 7;
}

/** Номер недели относительно текущей, к которой относится дата `iso`. */
export function weekOffsetOf(iso: string, now = new Date()): number {
  const target = mondayOf(parseIso(iso));
  const current = mondayOf(now);
  return Math.round((target.getTime() - current.getTime()) / (7 * 86_400_000));
}

/** Направление смены недели для анимации; null — если неделя не изменилась. */
export function weekSlideDirection(fromOffset: number | null, toOffset: number): 'forward' | 'backward' | null {
  if (fromOffset === null || fromOffset === toOffset) return null;
  return toOffset > fromOffset ? 'forward' : 'backward';
}

export function shiftIso(iso: string, days: number): string {
  const date = parseIso(iso);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

/** Сетка месяца с понедельника: всегда 6 недель, чтобы высота календаря не прыгала. */
export function monthGrid(year: number, month: number): CalendarCell[] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - ((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, index) => {
    const cell = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    const iso = isoDate(cell);
    return {
      iso,
      day: cell.getDate(),
      inMonth: cell.getMonth() === month,
      weekStartIso: mondayIso(iso),
    };
  });
}
