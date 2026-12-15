import { useState } from 'react';
import type { FormEvent } from 'react';

import type { Pair, ScheduleDay } from '@/api/types';
import { buildingById, buildingIdFromRoom, buildingIdOfNumber } from '@/map/buildings';
import { Icon } from '@/shared/ui/Icon';

import './schedule-search.css';

interface ScheduleSearchProps {
  days: ScheduleDay[];
  query: string;
  onQuery: (query: string) => void;
  onPick: (day: ScheduleDay, pair: Pair) => void;
  onAsk: (question: string) => void;
}

type Scope = 'week' | 'tpu';

function matchesOf(days: ScheduleDay[], query: string): { day: ScheduleDay; pair: Pair }[] {
  const needle = query.trim().toLowerCase();
  if (needle === '') return [];

  const found: { day: ScheduleDay; pair: Pair }[] = [];
  for (const day of days) {
    for (const pair of day.pairs) {
      const haystack = `${pair.subject} ${pair.room} ${pair.building ?? ''} ${pair.teacher ?? ''}`.toLowerCase();
      if (haystack.includes(needle)) found.push({ day, pair });
    }
  }
  return found;
}

/** Поиск по неделе прямо на экране: совпадения подсвечивают пары, а не уводят в чат. */
export function ScheduleSearch({ days, query, onQuery, onPick, onAsk }: ScheduleSearchProps) {
  const [scope, setScope] = useState<Scope>('week');
  const matches = matchesOf(days, query);
  const filled = query.trim() !== '';

  function reset() {
    onQuery('');
    setScope('week');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (filled && matches.length === 0) setScope('tpu');
  }

  return (
    <div className="find">
      <form className="find__form" role="search" onSubmit={submit}>
        <Icon name="search" size={16} />
        <input
          className="find__input"
          value={query}
          onChange={(event) => {
            onQuery(event.target.value);
            setScope('week');
          }}
          placeholder="Аудитория, группа, преподаватель"
          aria-label="Что найти в расписании"
        />
        {filled ? (
          <button className="find__go" type="button" onClick={reset} aria-label="Очистить поиск">
            <Icon name="close" size={14} />
          </button>
        ) : (
          <button className="find__go" type="submit" aria-label="Найти">
            <Icon name="arrow" size={15} />
          </button>
        )}
      </form>

      {filled ? (
        <div className="find__panel">
          <div className="find__scope" role="group" aria-label="Где искать">
            <button type="button" aria-pressed={scope === 'week'} onClick={() => setScope('week')}>
              Эта неделя
            </button>
            <button type="button" aria-pressed={scope === 'tpu'} onClick={() => setScope('tpu')}>
              По всему ТПУ
            </button>
          </div>

          {scope === 'week' ? (
            matches.length > 0 ? (
              <ul className="find__list">
                {matches.map(({ day, pair }) => {
                  const building = buildingById(
                    (pair.building ? buildingIdOfNumber(pair.building) : null) ?? buildingIdFromRoom(pair.room),
                  );
                  const place = building?.title ?? (pair.building ? `корп. ${pair.building}` : undefined);

                  return (
                    <li key={`${day.iso}-${pair.id}`}>
                      <button className="find__row" type="button" onClick={() => onPick(day, pair)}>
                        <span className="find__when">
                          {day.weekday}, {day.dateLabel.split(' ')[0]} · {pair.start}
                        </span>
                        <span className="find__what">{pair.subject}</span>
                        <span className="find__where">
                          {[
                            pair.kind,
                            pair.room ? `ауд. ${pair.room}${place ? `, ${place}` : ''}` : place,
                            building?.address,
                            pair.teacher,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="find__note">
                На этой неделе совпадений нет.{' '}
                <button className="find__switch" type="button" onClick={() => setScope('tpu')}>
                  Искать по всему ТПУ
                </button>
              </p>
            )
          ) : (
            <div className="find__tpu">
              <p className="find__note">
                Всё расписание ТПУ видит помощник: он ищет по rasp.tpu.ru и отвечает со ссылкой на источник.
              </p>
              <button className="btn btn--contrast" type="button" onClick={() => onAsk(`Найди в расписании ${query.trim()}`)}>
                Продолжить в Помощнике
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
