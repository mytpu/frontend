import { Fragment } from 'react';

import type { Pair, ScheduleDay } from '@/api/types';
import { PlaceLinks } from '@/map/PlaceLinks';
import { buildingIdFromRoom, buildingIdOfNumber, routeBetween } from '@/map/buildings';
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
  toId: string | null;
  route: string | null;
}

function pairBuildingId(pair: Pair): string | null {
  return buildingIdOfNumber(pair.building) ?? buildingIdFromRoom(pair.room);
}

/** Переход между корпусами: показываем только там, где парам действительно нужен переезд. */
function gapBetween(previous: Pair, next: Pair): Gap | null {
  if (previous.building === next.building) return null;
  const fromId = pairBuildingId(previous);
  const toId = pairBuildingId(next);
  return {
    minutes: minutesSinceMidnight(next.start) - minutesSinceMidnight(previous.end),
    from: previous.building,
    to: next.building,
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

        return (
          <Fragment key={pair.id}>
            {gap ? (
              <li className="agenda__gap">
                <span>
                  перемена {gap.minutes} мин · корп. {gap.from} → {gap.to}
                </span>
                <span className="agenda__gap-actions">
                  {gap.toId ? (
                    <button className="agenda__gap-go" type="button" onClick={() => onOpenRoom(pair)}>
                      На карте
                      <Icon name="arrow" size={13} />
                    </button>
                  ) : null}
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
                <span className="agenda__meta">
                  {pair.kind} ·{' '}
                  <button className="agenda__link" type="button" onClick={() => onOpenRoom(pair)}>
                    ауд. {pair.room}, корп. {pair.building}
                  </button>
                  {pair.teacher ? (
                    <>
                      {' · '}
                      <button className="agenda__link" type="button" onClick={() => onTeacher(pair.teacher ?? '')}>
                        {pair.teacher}
                      </button>
                    </>
                  ) : null}
                </span>
                <PlaceLinks id={pairBuildingId(pair)} />
              </span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
