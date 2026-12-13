import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';

import { api } from '@/api/client';
import type { Pair } from '@/api/types';
import { minutesSinceMidnight } from '@/shared/lib/useNow';
import { useAsync } from '@/shared/lib/useAsync';
import { Icon } from '@/shared/ui/Icon';
import { PageHeader } from '@/shared/ui/PageHeader';

import { BUILDINGS, KIND_LABEL, buildingById, buildingIdOfNumber, floorOf, routeBetween } from './buildings';
import type { Building, BuildingKind } from './buildings';
import { PlaceLinks } from './PlaceLinks';

import './map.css';
import './map-panel.css';

const CampusMapScene = lazy(() => import('./CampusMapScene').then((module) => ({ default: module.CampusMapScene })));

type Filter = 'all' | BuildingKind;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Всё' },
  { id: 'study', label: 'Учебные корпуса' },
  { id: 'dorm', label: 'Общежития' },
  { id: 'infra', label: 'Спорт и инфраструктура' },
];

interface Hop {
  from: Pair;
  to: Pair;
  fromId: string;
  toId: string;
  minutes: number;
}

/** Первый переход между корпусами в сегодняшних парах — его и рисуем дугой. */
function todayHop(pairs: Pair[]): Hop | null {
  for (let index = 0; index < pairs.length - 1; index += 1) {
    const from = pairs[index];
    const to = pairs[index + 1];
    const fromId = buildingIdOfNumber(from.building);
    const toId = buildingIdOfNumber(to.building);
    if (!fromId || !toId || fromId === toId) continue;
    return { from, to, fromId, toId, minutes: minutesSinceMidnight(to.start) - minutesSinceMidnight(from.end) };
  }
  return null;
}

export function CampusMapPage() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const loadAgenda = useCallback(() => api.agenda(0), []);
  const agenda = useAsync(loadAgenda);

  const focus = params.get('focus');
  const room = params.get('room') ?? '';
  const active = buildingById(focus);
  const todayDay = agenda.state.status === 'ready' ? agenda.state.data.days.find((day) => day.isToday) : null;
  const hop = todayDay ? todayHop(todayDay.pairs) : null;
  const hopRoute = hop ? routeBetween(hop.fromId, hop.toId) : null;
  const floor = floorOf(room);

  const list = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return BUILDINGS.filter(
      (building) =>
        (filter === 'all' || building.kind === filter) &&
        (needle === '' || building.title.toLowerCase().includes(needle)),
    );
  }, [filter, query]);

  /** Корпус выбирается поверх аудитории: номер из виджета остаётся, пока не сняли выбор. */
  function select(id: string | null, nextRoom?: string) {
    const next = new URLSearchParams(params);
    if (id) next.set('focus', id);
    else next.delete('focus');
    const keep = nextRoom ?? (id ? room : '');
    if (keep) next.set('room', keep);
    else next.delete('room');
    setParams(next, { replace: true });

    /* На телефоне после выбора корпуса страница сама поднимается к сцене: карточка и карта вверху. */
    if (!window.matchMedia('(max-width: 900px)').matches) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const first = list[0];
    if (first) select(first.id);
  }

  return (
    <>
      <PageHeader title="Кампус">
        <button className="btn btn--outline" type="button" onClick={() => select(null)} disabled={!active}>
          <Icon name="refresh" size={16} />
          Весь кампус
        </button>
      </PageHeader>

      <section className="map">
        <div className="map__stage">
          <Suspense fallback={<div className="map__loading">Загружаем 3D-карту…</div>}>
            <CampusMapScene
              focus={focus}
              route={hop ? [hop.fromId, hop.toId] : null}
              onPick={(id) => select(id)}
            />
          </Suspense>

          {active ? (
            <aside className="map__card">
              <div className="map__card-head">
                <h2 className="map__card-title">{active.title}</h2>
                <button className="map__card-close" type="button" onClick={() => select(null)} aria-label="Снять выбор">
                  <Icon name="close" size={16} />
                </button>
              </div>
              <p className="map__card-meta">
                {KIND_LABEL[active.kind]}
                {room ? ` · ауд. ${room}` : ''}
                {floor ? `, ${floor} этаж` : ''}
              </p>
              <PlaceLinks id={active.id} />
            </aside>
          ) : (
            <p className="map__hint">
              {room ? (
                `Ауд. ${room} — выберите корпус на карте.`
              ) : (
                <>
                  <span className="map__hint-mouse">Клик по корпусу — подлёт камеры. Колёсико — масштаб.</span>
                  <span className="map__hint-touch">Касание корпуса — подлёт. Двумя пальцами — масштаб.</span>
                </>
              )}
            </p>
          )}
        </div>

        <div className="map__panel">
          <form className="map__find" role="search" onSubmit={submit}>
            <Icon name="search" size={16} />
            <input
              className="map__input"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Корпус или общежитие"
              aria-label="Найти корпус на карте"
            />
          </form>

          <div className="map__filters" role="group" aria-label="Тип объектов">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                className="map__chip"
                type="button"
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {hop ? (
            <div className="map__hop-row">
              <button className="map__hop" type="button" onClick={() => select(hop.fromId, hop.from.room)}>
                <span className="map__hop-title">
                  {buildingById(hop.fromId)?.title} → {buildingById(hop.toId)?.title}
                </span>
                <span className="map__hop-meta">
                  {hop.from.end}–{hop.to.start} · перемена {hop.minutes} мин
                </span>
              </button>
              {hopRoute ? (
                <a className="map__hop-route" href={hopRoute} target="_blank" rel="noreferrer">
                  Маршрут
                  <Icon name="external" size={12} />
                </a>
              ) : null}
            </div>
          ) : null}

          <ul className="map__list">
            {list.map((building: Building) => (
              <li key={building.id}>
                <button
                  className="map__item"
                  type="button"
                  data-on={building.id === focus || undefined}
                  onClick={() => select(building.id)}
                >
                  <span className="map__item-title">{building.title}</span>
                  <span className="map__item-meta">
                    {KIND_LABEL[building.kind]}
                    {building.address ? ` · ${building.address}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {list.length === 0 ? <p className="map__empty">Ничего не нашлось</p> : null}

          {agenda.state.status === 'ready' && !hop ? (
            <p className="map__foot">Пары сегодня без переездов между корпусами.</p>
          ) : null}
        </div>
      </section>
    </>
  );
}

