import { lazy, Suspense, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';

import { Icon } from '@/shared/ui/Icon';
import { PageHeader } from '@/shared/ui/PageHeader';

import {
  BUILDINGS,
  KIND_LABEL,
  buildingById,
  buildingIdFromRoom,
  floorOf,
  routeBetween,
  twoGisRouteBetween,
} from './buildings';
import type { Building, BuildingKind } from './buildings';
import { MapPlaceholder } from './MapPlaceholder';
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

export function CampusMapPage() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [route, setRoute] = useState<[string, string] | null>(null);

  const room = params.get('room') ?? '';
  const focus = params.get('focus') ?? buildingIdFromRoom(room);
  const active = buildingById(focus);
  const floor = floorOf(room);
  const routeFrom = buildingById(route?.[0]);
  const routeTo = buildingById(route?.[1]);
  const routeUrl = route ? routeBetween(route[0], route[1]) : null;
  const tgisUrl = route ? twoGisRouteBetween(route[0], route[1]) : null;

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

  function resetSelection() {
    setRoute(null);
    select(null);
  }

  /** Обычный клик выбирает корпус и сбрасывает маршрут, Shift+клик — строит переход от выбранного. */
  function pick(id: string | null, shiftKey: boolean) {
    if (!id) {
      resetSelection();
      return;
    }
    if (shiftKey && active && active.id !== id) {
      setRoute([active.id, id]);
      select(id);
      return;
    }
    setRoute(null);
    select(id);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const first = list[0];
    if (first) pick(first.id, false);
  }

  return (
    <>
      <PageHeader title="Кампус">
        <button className="btn btn--outline" type="button" onClick={resetSelection} disabled={!active && !route}>
          <Icon name="refresh" size={16} />
          Весь кампус
        </button>
      </PageHeader>

      <section className="map">
        <div className="map__stage">
          <Suspense fallback={<MapPlaceholder label="Загружаем 3D-карту…" />}>
            <CampusMapScene
              focus={focus}
              route={route}
              onPick={pick}
            />
          </Suspense>

          {route && routeFrom && routeTo ? (
            <div className="map__route" role="status">
              <span className="map__route-text">
                <span className="map__route-label">Маршрут</span>
                <strong>{routeFrom.title}</strong>
                <Icon name="arrow" size={13} />
                <strong>{routeTo.title}</strong>
              </span>
              <span className="map__route-actions">
                {tgisUrl ? (
                  <a className="map__route-link" href={tgisUrl} target="_blank" rel="noreferrer">
                    2ГИС
                    <Icon name="external" size={12} />
                  </a>
                ) : null}
                {routeUrl ? (
                  <a className="map__route-link" href={routeUrl} target="_blank" rel="noreferrer">
                    Яндекс Карты
                    <Icon name="external" size={12} />
                  </a>
                ) : null}
                <button className="map__route-clear" type="button" onClick={() => setRoute(null)}>
                  Сбросить
                </button>
              </span>
            </div>
          ) : null}

          {active ? (
            <aside className="map__card">
              <div className="map__card-head">
                <h2 className="map__card-title">{active.title}</h2>
                <button className="map__card-close" type="button" onClick={resetSelection} aria-label="Снять выбор">
                  <Icon name="close" size={16} />
                </button>
              </div>
              <p className="map__card-meta">
                {KIND_LABEL[active.kind]}
                {room ? ` · ауд. ${room}` : ''}
                {floor ? `, ${floor} этаж` : ''}
              </p>
              <PlaceLinks id={active.id} routeFrom={route?.[0] ?? null} />
            </aside>
          ) : (
            <p className="map__hint">
              {room ? (
                `Ауд. ${room} — выберите корпус на карте.`
              ) : (
                <>
                  <span className="map__hint-mouse">
                    Клик — подлёт камеры. Shift + клик по другому корпусу — маршрут. Колёсико — масштаб.
                  </span>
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

          <ul className="map__list">
            {list.map((building: Building) => (
              <li key={building.id}>
                <button
                  className="map__item"
                  type="button"
                  data-on={building.id === focus || undefined}
                  onClick={(event) => pick(building.id, event.shiftKey)}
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
        </div>
      </section>
    </>
  );
}
