import { Fragment } from 'react';

import type { Pair, ScheduleDay } from '@/api/types';
import { PlaceLinks } from '@/map/PlaceLinks';
import { buildingById, buildingIdFromRoom, buildingIdOfNumber, routeBetween } from '@/map/buildings';
import { minutesSinceMidnight } from '@/shared/lib/useNow';
import { Icon } from '@/shared/ui/Icon';

import './schedule-pairs.css';

interface ScheduleDayListProps {
  day: ScheduleDay;
  running: string | null;
  onOpenRoom: (pair: Pair) => void;
  onTeacher: (teacher: string) => void;
}

interface Gap {
  minutes: number;
  from: string;
  to: string;
  toId: string;
  route: string | null;
}

function pairBuildingId(pair: Pair): string | null {
  return (pair.building ? buildingIdOfNumber(pair.building) : null) ?? buildingIdFromRoom(pair.room);
}

function buildingLabel(pair: Pair, id: string | null): string | null {
  return buildingById(id)?.title ?? (pair.building ? `корп. ${pair.building}` : null);
}

/** Переход между корпусами: показываем только там, где известны оба разных корпуса. */
function gapBetween(previous: Pair, next: Pair): Gap | null {
  const fromId = pairBuildingId(previous);
  const toId = pairBuildingId(next);
  if (!fromId || !toId || fromId === toId) return null;

  const from = buildingById(fromId)?.title ?? previous.building;
  const to = buildingById(toId)?.title ?? next.building;
  if (!from || !to) return null;

  return {
    minutes: minutesSinceMidnight(next.start) - minutesSinceMidnight(previous.end),
    from,
    to,
    toId,
    route: routeBetween(fromId, toId),
  };
}

/** Пары выбранного дня: аудитория, корпус с адресом и подсказка о переезде. */
export function ScheduleDayList({ day, running, onOpenRoom, onTeacher }: ScheduleDayListProps) {
  if (day.pairs.length === 0) return <p className="agenda__empty">Пар нет</p>;

  return (
    <ol className="agenda__list">
      {day.pairs.map((pair, index) => {
        const gap = index > 0 ? gapBetween(day.pairs[index - 1], pair) : null;
        const buildingId = pairBuildingId(pair);
        const place = buildingLabel(pair, buildingId);
        const roomLabel = pair.room ? `ауд. ${pair.room}${place ? `, ${place}` : ''}` : place;

        return (
          <Fragment key={pair.id}>
            {gap ? (
              <li className="agenda__gap">
                <span>
                  перемена {gap.minutes} мин · {gap.from} → {gap.to}
                </span>
                <span className="agenda__gap-actions">
                  <button className="agenda__gap-go" type="button" onClick={() => onOpenRoom(pair)}>
                    На карте
                    <Icon name="arrow" size={13} />
                  </button>
                  {gap.route ? (
                    <a className="agenda__gap-route" href={gap.route} target="_blank" rel="noreferrer">
                      Маршрут
                      <Icon name="external" size={12} />
                    </a>
                  ) : null}
                </span>
              </li>
            ) : null}

            <li className="agenda__pair" data-now={pair.id === running || undefined}>
              <span className="agenda__time">
                {pair.start}
                <span className="agenda__dash" aria-hidden="true">
                  –
                </span>
                {pair.end}
              </span>
              <span className="agenda__body">
                <span className="agenda__subject">{pair.subject}</span>
                {pair.kind || roomLabel || pair.teacher ? (
                  <span className="agenda__meta">
                    {pair.kind ?? ''}
                    {pair.kind && roomLabel ? ' · ' : ''}
                    {roomLabel ? (
                      buildingId ? (
                        <button className="agenda__link" type="button" onClick={() => onOpenRoom(pair)}>
                          {roomLabel}
                        </button>
                      ) : (
                        <span>{roomLabel}</span>
                      )
                    ) : null}
                    {pair.teacher ? (
                      <>
                        {pair.kind || roomLabel ? ' · ' : ''}
                        <button className="agenda__link" type="button" onClick={() => onTeacher(pair.teacher ?? '')}>
                          {pair.teacher}
                        </button>
                      </>
                    ) : null}
                  </span>
                ) : null}
                <PlaceLinks id={buildingId} onMap={buildingId ? () => onOpenRoom(pair) : undefined} />
              </span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
