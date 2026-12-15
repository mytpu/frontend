import { academicWeekdays, type AcademicData } from '../api/academic.ts';
import type { AgendaData, Pair, ScheduleDay } from '../api/types.ts';

type AcademicScheduleItem = Extract<AcademicData, { resource: 'schedule' }>['items'][number];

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
