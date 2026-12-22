import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';

import type { AcademicData } from '@/api/academic';
import { useAcademic } from '@/api/useAcademic';
import { api } from '@/api/client';
import type { AgendaData, Pair, ScheduleDay } from '@/api/types';
import { CampusMapDialog } from '@/map/CampusMapDialog';
import { buildingIdFromRoom, buildingIdOfNumber } from '@/map/buildings';
import { minutesSinceMidnight, useNow } from '@/shared/lib/useNow';
import { useAsync } from '@/shared/lib/useAsync';
import { Chip, ErrorBlock, Skeleton } from '@/shared/ui/Card';
import { Icon } from '@/shared/ui/Icon';
import { PageHeader } from '@/shared/ui/PageHeader';

import { ScheduleCalendarEntry } from './ScheduleCalendar';
import { ScheduleDayList } from './ScheduleDayList';
import { ScheduleSearch } from './ScheduleSearch';
import { TpuSearch } from './TpuSearch';
import { WeekCalendarPopover } from './WeekCalendarPopover';
import {
  academicToAgenda,
  weekMondayIso,
  weekOffsetOf,
  weekSlideDirection,
  weekdayIndexOf,
} from './scheduleAgenda';

import './schedule.css';
import './schedule-week.css';

const WEEKDAY_SHORT = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const LOAD_TICKS = 5;

interface MapTarget {
  id: string;
  room: string;
}

type AcademicSchedule = Extract<AcademicData, { resource: 'schedule' }>;

/** Показанная неделя: данные хранятся вместе со своим offset, пока грузится следующая. */
type WeekView =
  | { offset: number; source: 'tpu'; items: AcademicSchedule['items'] }
  | { offset: number; source: 'demo'; agenda: AgendaData };

function sameWeekView(left: WeekView | null, right: WeekView): boolean {
  if (!left || left.offset !== right.offset || left.source !== right.source) return false;
  if (left.source === 'tpu' && right.source === 'tpu') return left.items === right.items;
  return left.source === 'demo' && right.source === 'demo' && left.agenda === right.agenda;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Идущая пара — только у сегодняшнего дня: остальные дни просто список. */
function runningPair(day: ScheduleDay, now: number): string | null {
  if (!day.isToday) return null;
  return day.pairs.find((pair: Pair) => now >= minutesSinceMidnight(pair.start) && now < minutesSinceMidnight(pair.end))?.id ?? null;
}

export function SchedulePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const now = useNow();
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(() => (now.getDay() + 6) % 7);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [map, setMap] = useState<MapTarget | null>(null);
  const [view, setView] = useState<WeekView | null>(null);
  const viewRef = useRef<WeekView | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  const academic = params.get('academic');

  useEffect(() => {
    if (academic === 'grades' || academic === 'attendance' || academic === 'absences') {
      navigate(`/academics?tab=${academic === 'grades' ? 'grades' : 'absences'}`, { replace: true });
    }
  }, [academic, navigate]);

  const loadDemo = useCallback(async () => ({ offset, data: await api.agenda(offset) }), [offset]);
  const demo = useAsync(loadDemo);
  const weekStart = useMemo(() => weekMondayIso(offset, now), [offset, now]);
  const academicSchedule = useAcademic('schedule', 0, weekStart);

  const academicState = academicSchedule.state;
  const academicData = academicState.status === 'ready' && academicState.data.resource === 'schedule'
    ? academicState.data
    : null;
  /* Демо-расписание подставляем, только когда учебный API недоступен, — как и раньше. */
  const demoAllowed = (academicState.status === 'absent' || academicState.status === 'error') &&
    new URLSearchParams(window.location.search).has('demo');
  const demoReady = demoAllowed && demo.state.status === 'ready' && demo.state.data.offset === offset
    ? demo.state.data.data
    : null;
  const pendingView: WeekView | null = academicData
    ? { offset, source: 'tpu', items: academicData.items }
    : demoReady
      ? { offset, source: 'demo', agenda: demoReady }
      : null;
  /* Пока новая неделя грузится, на экране остаётся последняя показанная. */
  const shown = view ?? pendingView;

  const acceptView = useCallback((next: WeekView) => {
    const current = viewRef.current;
    if (sameWeekView(current, next)) return;
    const direction = weekSlideDirection(current?.offset ?? null, next.offset);
    const commit = () => {
      viewRef.current = next;
      setView(next);
    };
    viewRef.current = next;
    if (!direction || prefersReducedMotion() || typeof document === 'undefined' ||
        typeof document.startViewTransition !== 'function') {
      commit();
      return;
    }
    /* startViewTransition и flushSync — вне синхронного рендера React, иначе React ругается на flushSync. */
    queueMicrotask(() => {
      document.startViewTransition({
        update: () => {
          flushSync(commit);
        },
        types: [direction],
      });
    });
  }, []);

  useEffect(() => {
    if (academicData) acceptView({ offset, source: 'tpu', items: academicData.items });
  }, [academicData, offset, acceptView]);

  useEffect(() => {
    if (demoReady) acceptView({ offset, source: 'demo', agenda: demoReady });
  }, [demoReady, offset, acceptView]);

  const data = useMemo<AgendaData | null>(() => {
    if (!shown) return null;
    return shown.source === 'tpu' ? academicToAgenda(shown.items, shown.offset, now) : shown.agenda;
  }, [shown, now]);

  const isLive = shown?.source === 'tpu';
  const selectedDay = data ? Math.min(selectedIndex, data.days.length - 1) : 0;
  const day = data?.days[selectedDay] ?? null;
  const running = day ? runningPair(day, minutesSinceMidnight(now)) : null;
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const waiting = !data && (academicState.status === 'loading' ||
    (academicState.status !== 'ready' && demo.state.status !== 'error' && !demoReady));

  useEffect(() => {
    if (!calendarOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setCalendarOpen(false);
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [calendarOpen]);

  function ask(text: string) {
    navigate(`/assistant?q=${encodeURIComponent(text)}`);
  }

  function openRoom(pair: Pair) {
    const id = (pair.building ? buildingIdOfNumber(pair.building) : null) ?? buildingIdFromRoom(pair.room);
    if (id) setMap({ id, room: pair.room });
  }

  function shiftWeek(delta: number) {
    setOffset((value) => value + delta);
    setCalendarOpen(false);
  }

  function jumpTo(iso: string) {
    if (iso === '') return;
    setOffset(weekOffsetOf(iso, now));
    setSelectedIndex(weekdayIndexOf(iso));
  }

  function goToday() {
    setOffset(0);
    setSelectedIndex((now.getDay() + 6) % 7);
    setCalendarOpen(false);
  }

  return (
    <>
      <PageHeader title="Расписание">
        <a className="btn btn--outline" href="https://rasp.tpu.ru" target="_blank" rel="noreferrer">
          rasp.tpu.ru
          <Icon name="external" size={15} />
        </a>
      </PageHeader>

      <div className="schedule-page">
        {academicState.status === 'error' ? (
          <ErrorBlock
            compact
            message={academicState.message}
            onRetry={academicState.canRetry ? academicSchedule.reload : undefined}
          />
        ) : null}

        {waiting ? <Skeleton lines={6} /> : null}
        {demoAllowed && demo.state.status === 'error' ? (
          <ErrorBlock message={demo.state.message} onRetry={demo.reload} />
        ) : null}

        {data && day ? (
          <section className="agenda">
          <div className="agenda__bar">
            <div className="agenda__nav" ref={navRef}>
              <div className="agenda__stepper">
                <button
                  className="agenda__step"
                  type="button"
                  aria-label="Предыдущая неделя"
                  onClick={() => shiftWeek(-1)}
                >
                  <Icon name="arrow" size={15} className="agenda__arrow--back" />
                </button>
                <button
                  className="agenda__week-btn"
                  type="button"
                  aria-expanded={calendarOpen}
                  aria-label={`Выбрать дату и неделю (${data.weekLabel})`}
                  onClick={() => setCalendarOpen((open) => !open)}
                >
                  <Icon name="calendar" size={15} />
                  <span>{data.weekLabel}</span>
                </button>
                <button
                  className="agenda__step"
                  type="button"
                  aria-label="Следующая неделя"
                  onClick={() => shiftWeek(1)}
                >
                  <Icon name="arrow" size={15} />
                </button>
              </div>

              {shown && (shown.offset !== 0 || !day.isToday) ? (
                <button className="agenda__today" type="button" onClick={goToday}>
                  Сегодня
                </button>
              ) : null}

              {!isLive ? <Chip tone="demo">демо</Chip> : null}

              {calendarOpen ? (
                <WeekCalendarPopover
                  selectedIso={day.iso}
                  todayIso={todayIso}
                  onPick={jumpTo}
                  onToday={goToday}
                  onClose={() => setCalendarOpen(false)}
                />
              ) : null}
            </div>

            <ScheduleSearch
              days={data.days}
              query={query}
              onQuery={setQuery}
              onPick={(picked) => {
                const index = data.days.findIndex((item) => item.iso === picked.iso);
                if (index >= 0) setSelectedIndex(index);
                /* Выбранная строка закрывает панель результатов: дальше человек смотрит день. */
                setQuery('');
              }}
              onAsk={ask}
            />
          </div>

          <div className="agenda__week">
            <div className="agenda__days" role="tablist" aria-label="Дни недели">
              {data.days.map((item, index) => (
                <button
                  key={item.iso}
                  role="tab"
                  type="button"
                  aria-selected={index === selectedDay}
                  className="agenda__day"
                  data-on={index === selectedDay || undefined}
                  data-today={item.isToday || undefined}
                  onClick={() => setSelectedIndex(index)}
                >
                  <span className="agenda__wd">{WEEKDAY_SHORT[index]}</span>
                  <span className="agenda__num">{item.dateLabel.split(' ')[0]}</span>
                  <span className="agenda__load" aria-hidden="true">
                    {Array.from({ length: LOAD_TICKS }, (_, tick) => (
                      <span key={tick} className="agenda__tick" data-on={tick < Math.min(item.pairs.length, LOAD_TICKS) || undefined} />
                    ))}
                  </span>
                  <span className="sr-only">{item.pairs.length} пар</span>
                </button>
              ))}
            </div>

            <div className="agenda__panel">
              <header className="agenda__panel-head">
                <h2 className="agenda__panel-title">
                  {day.weekday}, {day.dateLabel}
                </h2>
                {running ? <Chip tone="ok">идёт</Chip> : null}
              </header>

              <ScheduleDayList
                day={day}
                running={running}
                onOpenRoom={openRoom}
                onTeacher={(teacher) => setQuery(teacher)}
              />
            </div>
          </div>

          <CampusMapDialog open={map !== null} onClose={() => setMap(null)} focus={map?.id ?? null} room={map?.room ?? ''} />
          </section>
        ) : null}

        <ScheduleCalendarEntry />
        <TpuSearch />
      </div>
    </>
  );
}
