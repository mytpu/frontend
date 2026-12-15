import { Link } from 'react-router-dom';

import { academicWeekdays, type AcademicData } from '@/api/academic';
import { useAcademic } from '@/api/useAcademic';
import { minutesSinceMidnight, useNow } from '@/shared/lib/useNow';
import { Card, Chip, ErrorBlock, Skeleton } from '@/shared/ui/Card';

import { buildingById, buildingHref, buildingIdFromRoom, buildingIdOfNumber } from '@/map/buildings';

import { rowsFor, type WidgetCols, type WidgetRows } from '../boardStore';
import { demoBuildingOfRoom } from './roomBuilding';
import './widgets.css';

type ScheduleData = Extract<AcademicData, { resource: 'schedule' }>;
type GradesData = Extract<AcademicData, { resource: 'grades' }>;

interface AcademicWidgetProps {
  resource: 'schedule' | 'grades';
  cols: WidgetCols;
  rows: WidgetRows;
}

export function AcademicWidget({ resource, cols, rows }: AcademicWidgetProps) {
  const { state, reload } = useAcademic(resource);
  const limit = rowsFor(cols, rows);
  const title = resource === 'schedule' ? 'Моё расписание' : 'Оценки';

  return (
    <Card
      title={title}
      className="widget"
      badge={state.status === 'ready' && state.data.source === 'mock' ? <Chip tone="demo">Демо</Chip> : undefined}
    >
      {state.status === 'loading' ? <Skeleton lines={2} /> : null}
      {state.status === 'absent' ? <p className="widget__empty">Учебные данные не настроены на этом стенде.</p> : null}
      {state.status === 'error' ? (
        <ErrorBlock message={state.message} onRetry={state.canRetry ? reload : undefined} compact />
      ) : null}
      {state.status === 'ready' ? (
        <>
          {state.data.resource === 'schedule' ? <Schedule data={state.data} limit={limit} /> : null}
          {state.data.resource === 'grades' ? <Grades data={state.data} limit={limit} /> : null}
          <Link to={`/schedule?academic=${resource}`} className="btn btn--outline">
            Открыть раздел
          </Link>
        </>
      ) : null}
    </Card>
  );
}

/** Сегодняшние пары по учебным данным: идущая пара, минуты до конца и вход на карту из аудитории. */
function Schedule({ data, limit }: { data: ScheduleData; limit: number }) {
  const now = useNow();
  const weekday = academicWeekdays[(now.getDay() + 6) % 7];
  const minutes = minutesSinceMidnight(now);
  const pairs = data.items
    .filter((row) => row.dayOfWeek === weekday)
    .sort((left, right) => left.start.localeCompare(right.start));
  const running = pairs.find(
    (row) => minutes >= minutesSinceMidnight(row.start) && minutes < minutesSinceMidnight(row.end),
  );

  if (pairs.length === 0) return <p className="widget__empty">Сегодня пар нет</p>;

  return (
    <>
      {running ? (
        <div className="now">
          <p className="now__label">
            Сейчас · {running.start}–{running.end}
            <span className="now__left">ещё {minutesSinceMidnight(running.end) - minutes} мин</span>
          </p>
          <p className="now__subject">{running.subject}</p>
          {running.room ? (
            <p className="now__meta">
              <RoomLink room={running.room} buildingName={running.building} demo={data.source === 'mock'} />
            </p>
          ) : null}
        </div>
      ) : null}

      <ul className="rows">
        {pairs.slice(0, limit).map((row, index) => {
          const state = row === running ? 'now' : minutes >= minutesSinceMidnight(row.end) ? 'past' : 'next';
          return (
            <li className="row" data-state={state} key={`${row.start}-${index}`}>
              <span className="row__body">
                <span className="row__title">{row.subject}</span>
                <span className="row__meta">
                  {row.start}–{row.end}
                  {row.room ? (
                    <>
                      {' · '}
                      <RoomLink room={row.room} buildingName={row.building} demo={data.source === 'mock'} />
                    </>
                  ) : null}
                </span>
              </span>
              {state === 'now' ? <Chip tone="ok">идёт</Chip> : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Номер аудитории открывает 3D-карту и автоматически фокусируется на корпусе, если он распознан. */
function RoomLink({ room, buildingName, demo }: { room: string; buildingName?: string; demo: boolean }) {
  const buildingId =
    buildingIdOfNumber(buildingName) ?? buildingIdFromRoom(room) ?? (demo ? demoBuildingOfRoom(room) : null);
  const building = buildingById(buildingId);
  const to = buildingId ? buildingHref(buildingId, room) : `/map?${new URLSearchParams({ room }).toString()}`;

  return (
    <Link className="pair__link" to={to} aria-label={`Аудитория ${room} на карте кампуса`}>
      ауд. {room}
      {building ? ` (${building.title})` : buildingName ? ` (${buildingName})` : ''}
    </Link>
  );
}

/** Оценки: средний результат и шкала по предметам вместо голого списка баллов. */
function Grades({ data, limit }: { data: GradesData; limit: number }) {
  if (data.items.length === 0) return <p className="widget__empty">Оценок пока нет</p>;

  const percentOf = (score: number, maxScore: number) => Math.round((score / maxScore) * 100);
  const average = Math.round(
    data.items.reduce((sum, row) => sum + percentOf(row.score, row.maxScore), 0) / data.items.length,
  );

  return (
    <>
      <p className="marks">
        <span className="marks__value">{average}%</span>
        <span className="marks__label">средний результат</span>
      </p>

      <ul className="rows">
        {data.items.slice(0, limit).map((row, index) => {
          const percent = percentOf(row.score, row.maxScore);
          return (
            <li className="row" key={`${row.subject}-${index}`}>
              <span className="row__body">
                <span className="row__title">{row.subject}</span>
                <span
                  className="marks__bar"
                  role="progressbar"
                  aria-label={`${row.subject}: ${percent}%`}
                  aria-valuenow={percent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <span
                    className="marks__fill"
                    data-tone={percent >= 70 ? 'ok' : percent >= 50 ? 'warn' : 'low'}
                    style={{ width: `${percent}%` }}
                  />
                </span>
              </span>
              <span className="row__side">
                {row.score} / {row.maxScore}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
