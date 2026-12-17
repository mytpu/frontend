import { Fragment } from 'react';

import type { Pair, ScheduleDay } from '@/api/types';
import { PlaceLinks } from '@/map/PlaceLinks';
import { buildingById, buildingIdFromRoom, buildingIdOfNumber, routeBetween, twoGisRouteBetween } from '@/map/buildings';
import { Icon } from '@/shared/ui/Icon';

import './schedule-pairs.css';
import { gapBetweenGroups, groupSchedule } from './scheduleAgenda';

interface ScheduleDayListProps {
  day: ScheduleDay;
  running: string | null;
  onOpenRoom: (pair: Pair) => void;
  onTeacher: (teacher: string) => void;
}

function pairBuildingId(pair: Pair): string | null {
  return (pair.building ? buildingIdOfNumber(pair.building) : null) ?? buildingIdFromRoom(pair.room);
}

function buildingLabel(pair: Pair, id: string | null): string | null {
  return buildingById(id)?.title ?? (pair.building ? `корп. ${pair.building}` : null);
}

function windowLabel(numbers: number[]): string {
  const first = numbers[0];
  const last = numbers.at(-1);
  return numbers.length === 1
    ? `Свободна пара № ${first}`
    : `Свободны пары № ${first}–${last}`;
}

/** Пары выбранного дня: слоты с одинаковым временем, номера пар, окна и переходы между корпусами. */
export function ScheduleDayList({ day, running, onOpenRoom, onTeacher }: ScheduleDayListProps) {
  if (day.pairs.length === 0) return <p className="agenda__empty">Пар нет</p>;

  const groups = groupSchedule(day.pairs);

  return (
    <ol className="agenda__list">
      {groups.map((group, index) => {
        const previous = index > 0 ? groups[index - 1] : null;
        const gap = previous ? gapBetweenGroups(previous, group) : null;
        const previousBuilding = previous ? pairBuildingId(previous.pairs.at(-1)!) : null;
        const nextBuilding = group.pairs[0] ? pairBuildingId(group.pairs[0]) : null;
        const route = previousBuilding && nextBuilding && previousBuilding !== nextBuilding
          ? routeBetween(previousBuilding, nextBuilding)
          : null;
        const tgisRoute = previousBuilding && nextBuilding && previousBuilding !== nextBuilding
          ? twoGisRouteBetween(previousBuilding, nextBuilding)
          : null;

        return (
          <Fragment key={group.id}>
            {gap?.kind === 'window' ? (
              <li className="agenda__window">
                <span className="agenda__window-num">Окно</span>
                <span className="agenda__window-text">{windowLabel(gap.numbers)}</span>
              </li>
            ) : gap?.kind === 'break' ? (
              <li className="agenda__gap">
                <span>перемена {gap.minutes} мин</span>
                <span className="agenda__gap-actions">
                  <button className="agenda__gap-go" type="button" onClick={() => onOpenRoom(group.pairs[0]!)}>
                    На карте
                    <Icon name="arrow" size={13} />
                  </button>
                  {route ? (
                    <a className="agenda__gap-route" href={route} target="_blank" rel="noreferrer">
                      Маршрут Яндекс
                      <Icon name="external" size={12} />
                    </a>
                  ) : null}
                  {tgisRoute ? (
                    <a className="agenda__gap-route" href={tgisRoute} target="_blank" rel="noreferrer">
                      Маршрут 2ГИС
                      <Icon name="external" size={12} />
                    </a>
                  ) : null}
                </span>
              </li>
            ) : null}

            <li
              className="agenda__pair"
              data-now={group.pairs.some((pair) => pair.id === running) || undefined}
            >
              <span className="agenda__when">
                {group.number !== null ? <span className="agenda__pair-num">{group.number} пара</span> : null}
                <span className="agenda__time">
                  {group.start}
                  <span className="agenda__dash" aria-hidden="true">
                    –
                  </span>
                  {group.end}
                </span>
              </span>

              <span className="agenda__slot-body">
                {group.pairs.length > 1 ? (
                  <span className="agenda__double">
                    {group.pairs.length === 2 ? 'сдвоенная пара' : `${group.pairs.length} пары одновременно`}
                  </span>
                ) : null}
                {group.pairs.map((pair) => {
                  const buildingId = pairBuildingId(pair);
                  const place = buildingLabel(pair, buildingId);
                  const where = [place, pair.room ? `ауд. ${pair.room}` : null].filter(Boolean).join(' · ');

                  return (
                    <span className="agenda__entry" key={pair.id}>
                      <span className="agenda__subject">{pair.subject}</span>

                      {pair.kind || pair.teacher ? (
                        <span className="agenda__meta">
                          {pair.kind ? <span className="agenda__kind">{pair.kind}</span> : null}
                          {pair.kind && pair.teacher ? (
                            <span className="agenda__dot" aria-hidden="true">·</span>
                          ) : null}
                          {pair.teacher ? (
                            <button
                              className="agenda__link"
                              type="button"
                              onClick={() => onTeacher(pair.teacher ?? '')}
                            >
                              {pair.teacher}
                            </button>
                          ) : null}
                        </span>
                      ) : null}

                      {where ? (
                        <span className="agenda__where">
                          {buildingId ? (
                            <button className="agenda__link" type="button" onClick={() => onOpenRoom(pair)}>
                              {where}
                            </button>
                          ) : (
                            <span>{where}</span>
                          )}
                        </span>
                      ) : null}

                      <PlaceLinks id={buildingId} onMap={buildingId ? () => onOpenRoom(pair) : undefined} />
                    </span>
                  );
                })}
              </span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
