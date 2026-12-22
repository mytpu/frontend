import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { type AcademicData, type DisciplineRow, loadDisciplines } from '@/api/academic';
import { SESSION_EXPIRED, useViewer } from '@/auth/session';
import { useAcademic } from '@/api/useAcademic';
import { minutesSinceMidnight, useNow } from '@/shared/lib/useNow';
import { Card, Chip, ErrorBlock, Skeleton } from '@/shared/ui/Card';

import { buildingById, buildingHref, buildingIdFromRoom, buildingIdOfNumber } from '@/map/buildings';
import { academicToAgenda, gapBetweenGroups, groupSchedule } from '@/pages/scheduleAgenda';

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
  const { id } = useViewer();
  const [disciplineData, setDisciplineData] = useState<{
    source: 'mock' | 'tpu'; items: DisciplineRow[];
  } | null>(null);
  useEffect(() => {
    if (resource !== 'grades') {
      setDisciplineData(null);
      return;
    }
    const ctrl = new AbortController();
    void loadDisciplines(ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) setDisciplineData(data);
      })
      .catch((error: unknown) => {
        if (ctrl.signal.aborted) return;
        if ((error as { status?: number } | null)?.status === 401) window.dispatchEvent(new Event(SESSION_EXPIRED));
      });
    return () => ctrl.abort();
  }, [id, resource]);
  const disciplineItems = resource === 'grades' ? disciplineData?.items ?? [] : [];
  const loaded = state.status === 'ready';

  return (
    <Card
      title={title}
      className="widget"
      badge={
        (state.status === 'ready' && state.data.source === 'mock')
          || (resource === 'grades' && disciplineData?.source === 'mock') ? <Chip tone="demo">Демо</Chip> : undefined
      }
    >
      {state.status === 'loading' && !loaded ? <Skeleton lines={2} /> : null}
      {state.status === 'absent' && disciplineItems.length === 0 ? <p className="widget__empty">Учебные данные не настроены на этом стенде.</p> : null}
      {state.status === 'error' && disciplineItems.length === 0 ? (
        <ErrorBlock message={state.message} onRetry={state.canRetry ? reload : undefined} compact />
      ) : null}
      {resource === 'grades' && disciplineItems.length > 0 ? (
        <Grades data={{ resource: 'grades', source: disciplineData?.source ?? 'tpu',
          items: disciplineRowsToGrades(disciplineItems) }} limit={limit} />
      ) : null}
      {state.status === 'ready' ? (
        <>
          {state.data.resource === 'schedule' ? <Schedule data={state.data} limit={limit} /> : null}
          {state.data.resource === 'grades' && disciplineItems.length === 0 ? <Grades data={state.data} limit={limit} /> : null}
        </>
      ) : null}
      {state.status === 'ready' || disciplineItems.length > 0 || resource === 'grades' ? (
        <Link to={resource === 'schedule' ? '/schedule' : '/academics?tab=grades'} className="btn btn--outline">
          Открыть раздел
        </Link>
      ) : null}
    </Card>
  );
}

function disciplineRowsToGrades(rows: DisciplineRow[]): GradesData['items'] {
  return rows.map((row) => {
    const final = row.detail?.finalAssessment;
    const score = row.score ?? final?.score;
    const maxScore = final?.maxScore ?? 100;
    return {
      subject: row.name,
      ...(score !== undefined && Number.isFinite(score) ? { score: Math.round(score), maxScore: Math.round(maxScore) } : {}),
      ...(row.kind ? { kind: row.kind } : {}),
    };
  });
}

/** Сегодняшние пары по учебным данным: идущая пара, минуты до конца и вход на карту из аудитории. */
function Schedule({ data, limit }: { data: ScheduleData; limit: number }) {
  const now = useNow();
  const minutes = minutesSinceMidnight(now);
  const today = academicToAgenda(data.items, 0, now).days.find((day) => day.isToday);
  const pairs = today?.pairs ?? [];
  const running = pairs.find(
    (row) => minutes >= minutesSinceMidnight(row.start) && minutes < minutesSinceMidnight(row.end),
  );

  if (pairs.length === 0) return <p className="widget__empty">Сегодня пар нет</p>;
  const groups = groupSchedule(pairs).slice(0, limit);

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
        {groups.map((group, index) => {
          const previous = index > 0 ? groups[index - 1] : null;
          const gap = previous ? gapBetweenGroups(previous, group) : null;
          const isRunning = group.pairs.some((pair) => pair.id === running?.id);
          const state = isRunning ? 'now' : minutes >= minutesSinceMidnight(group.end) ? 'past' : 'next';
          return (
            <Fragment key={group.id}>
              {gap?.kind === 'window' ? (
                <li className="row row--gap">
                  <span className="row__body">
                    <span className="row__meta">
                      Окно · {gap.numbers.length === 1 ? `Свободна пара № ${gap.numbers[0]}` : `Свободны пары № ${gap.numbers[0]}–${gap.numbers.at(-1)}`}
                    </span>
                  </span>
                </li>
              ) : gap?.kind === 'break' ? (
                <li className="row row--gap">
                  <span className="row__body">
                    <span className="row__meta">перемена {gap.minutes} мин</span>
                  </span>
                </li>
              ) : null}
              <li className="row" data-state={state}>
                <span className="row__when">
                  {group.number !== null ? <span className="row__pair-num">{group.number} пара</span> : null}
                  <span className="row__time">
                    {group.start}–{group.end}
                  </span>
                </span>
                <span className="row__body">
                  {group.pairs.length > 1 ? (
                    <span className="row__meta">
                      {group.pairs.length === 2 ? 'сдвоенная пара' : `${group.pairs.length} пары одновременно`}
                    </span>
                  ) : null}
                  {group.pairs.map((pair) => (
                    <span className="row__pair" key={pair.id}>
                      <span className="row__title">{pair.subject}</span>
                      {pair.kind || pair.teacher || pair.room || pair.building ? (
                        <span className="row__meta">
                          {[pair.kind, pair.teacher].filter(Boolean).join(' · ')}
                          {pair.kind || pair.teacher ? (pair.room || pair.building ? ' · ' : '') : null}
                          {pair.room ? (
                            <RoomLink room={pair.room} buildingName={pair.building} demo={data.source === 'mock'} />
                          ) : pair.building ? (
                            buildingById(buildingIdOfNumber(pair.building))?.title ?? pair.building
                          ) : null}
                        </span>
                      ) : null}
                    </span>
                  ))}
                </span>
                {isRunning ? <Chip tone="ok">идёт</Chip> : null}
              </li>
            </Fragment>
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
  type Scored = GradesData['items'][number] & { score: number; maxScore: number };
  const scored = data.items.filter((row): row is Scored =>
    typeof row.score === 'number' && typeof row.maxScore === 'number' && row.maxScore > 0);
  if (scored.length === 0) return <p className="widget__empty">Оценок пока нет</p>;

  const percentOf = (score: number, maxScore: number) => Math.round((score / maxScore) * 100);
  const average = Math.round(
    scored.reduce((sum, row) => sum + percentOf(row.score, row.maxScore), 0) / scored.length,
  );

  return (
    <>
      <p className="marks">
        <span className="marks__value">{average}%</span>
        <span className="marks__label">средний результат</span>
      </p>

      <ul className="rows">
        {scored.slice(0, limit).map((row, index) => {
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
