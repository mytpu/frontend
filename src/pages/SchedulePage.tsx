import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useAcademic } from '@/api/useAcademic';
import { api } from '@/api/client';
import type { Pair, ScheduleDay } from '@/api/types';
import { CampusMapDialog } from '@/map/CampusMapDialog';
import { buildingIdFromRoom, buildingIdOfNumber } from '@/map/buildings';
import { minutesSinceMidnight, useNow } from '@/shared/lib/useNow';
import { useAsync } from '@/shared/lib/useAsync';
import { Chip, ErrorBlock, Skeleton } from '@/shared/ui/Card';
import { Icon } from '@/shared/ui/Icon';
import { PageHeader } from '@/shared/ui/PageHeader';

import { AcademicDemo } from './AcademicDemo';
import { ScheduleCalendarEntry } from './ScheduleCalendar';
import { ScheduleDayList } from './ScheduleDayList';
import { ScheduleSearch } from './ScheduleSearch';
import { TpuSearch } from './TpuSearch';
import { academicToAgenda } from './scheduleAgenda';

import './schedule.css';
import './schedule-week.css';

const WEEKDAY_SHORT = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const LOAD_TICKS = 5;

interface MapTarget {
  id: string;
  room: string;
}

/** Идущая пара — только у сегодняшнего дня: остальные дни просто список. */
function runningPair(day: ScheduleDay, now: number): string | null {
  if (!day.isToday) return null;
  return day.pairs.find((pair: Pair) => now >= minutesSinceMidnight(pair.start) && now < minutesSinceMidnight(pair.end))?.id ?? null;
}

export function SchedulePage() {
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [map, setMap] = useState<MapTarget | null>(null);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const now = useNow();

  const academic = params.get('academic');
  const initial = academic === 'grades' || academic === 'attendance' ? academic : 'schedule';

  const load = useCallback(() => api.agenda(offset), [offset]);
  const agenda = useAsync(load);
  const academicSchedule = useAcademic('schedule');

  const academicData =
    academicSchedule.state.status === 'ready' && academicSchedule.state.data.resource === 'schedule'
      ? academicSchedule.state.data
      : null;

  const liveAgenda = useMemo(
    () => (academicData ? academicToAgenda(academicData.items) : null),
    [academicData],
  );

  const isAcademicLoading = academicSchedule.state.status === 'loading';
  const data = liveAgenda ?? (!isAcademicLoading && agenda.state.status === 'ready' ? agenda.state.data : null);
  const isLive = academicData?.source === 'tpu';
  const showWeekControls = liveAgenda === null;

  const day =
    data?.days.find((item) => item.iso === selected) ?? data?.days.find((item) => item.isToday) ?? data?.days[0] ?? null;
  const running = day ? runningPair(day, minutesSinceMidnight(now)) : null;

  function ask(text: string) {
    navigate(`/assistant?q=${encodeURIComponent(text)}`);
  }

  function openRoom(pair: Pair) {
    const id = (pair.building ? buildingIdOfNumber(pair.building) : null) ?? buildingIdFromRoom(pair.room);
    if (id) setMap({ id, room: pair.room });
  }

  function jumpTo(iso: string) {
    if (iso === '') return;
    const [year, month, dayNumber] = iso.split('-').map(Number);
    const target = new Date(year, month - 1, dayNumber);
    const monday = (value: Date) => {
      const date = new Date(value.getFullYear(), value.getMonth(), value.getDate());
      date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
      return date;
    };
    setOffset(Math.round((monday(target).getTime() - monday(new Date()).getTime()) / (7 * 86400000)));
    setSelected(iso);
  }

  function goToday() {
    setOffset(0);
    setSelected('');
  }

  return (
    <>
      <PageHeader title="Расписание">
        <a className="btn btn--outline" href="https://rasp.tpu.ru" target="_blank" rel="noreferrer">
          rasp.tpu.ru
          <Icon name="external" size={15} />
        </a>
      </PageHeader>

      {academicSchedule.state.status === 'error' ? (
        <ErrorBlock
          compact
          message={academicSchedule.state.message}
          onRetry={academicSchedule.state.canRetry ? academicSchedule.reload : undefined}
        />
      ) : null}

      {isAcademicLoading || (!liveAgenda && agenda.state.status === 'loading') ? <Skeleton lines={6} /> : null}
      {!isAcademicLoading && !liveAgenda && agenda.state.status === 'error' ? (
        <ErrorBlock message={agenda.state.message} onRetry={agenda.reload} />
      ) : null}

      {data && day ? (
        <section className="agenda">
          <div className="agenda__bar">
            <div className="agenda__nav">
              {showWeekControls ? (
                <>
                  <button
                    className="agenda__arrow"
                    type="button"
                    aria-label="Предыдущая неделя"
                    onClick={() => setOffset((value) => value - 1)}
                  >
                    <Icon name="arrow" size={16} className="agenda__arrow--back" />
                  </button>
                  <span className="agenda__range">{data.weekLabel}</span>
                  <button
                    className="agenda__arrow"
                    type="button"
                    aria-label="Следующая неделя"
                    onClick={() => setOffset((value) => value + 1)}
                  >
                    <Icon name="arrow" size={16} />
                  </button>
                  <button className="agenda__today" type="button" onClick={goToday}>
                    Сегодня
                  </button>
                  <label className="agenda__date-btn" title="Перейти к неделе">
                    <Icon name="calendar" size={16} />
                    <input
                      className="agenda__date"
                      type="date"
                      aria-label="Перейти к неделе"
                      onChange={(event) => jumpTo(event.target.value)}
                    />
                  </label>
                </>
              ) : (
                <>
                  <span className="agenda__range">Неделя · {data.weekLabel}</span>
                  {selected !== '' && !day.isToday ? (
                    <button className="agenda__today" type="button" onClick={goToday}>
                      Сегодня
                    </button>
                  ) : null}
                </>
              )}
              {!isLive ? <Chip tone="demo">демо</Chip> : null}
            </div>

            <ScheduleSearch
              days={data.days}
              query={query}
              onQuery={setQuery}
              onPick={(picked) => {
                setSelected(picked.iso);
                /* Выбранная строка закрывает панель результатов: дальше человек смотрит день. */
                setQuery('');
              }}
              onAsk={ask}
            />
          </div>

          <div className="agenda__days" role="tablist" aria-label="Дни недели">
            {data.days.map((item, index) => (
              <button
                key={item.iso}
                role="tab"
                type="button"
                aria-selected={item.iso === day.iso}
                className="agenda__day"
                data-on={item.iso === day.iso || undefined}
                data-today={item.isToday || undefined}
                onClick={() => setSelected(item.iso)}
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

          <CampusMapDialog open={map !== null} onClose={() => setMap(null)} focus={map?.id ?? null} room={map?.room ?? ''} />
        </section>
      ) : null}

      <AcademicDemo
        key={`${initial}-${academicData !== null || isAcademicLoading ? 'tabs' : 'all'}`}
        initial={initial}
        hideSchedule={academicData !== null || isAcademicLoading}
      />
      <ScheduleCalendarEntry />
      <TpuSearch />
    </>
  );
}
