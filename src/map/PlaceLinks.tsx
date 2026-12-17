import { Icon } from '@/shared/ui/Icon';

import { buildingById, mapLinks, routeBetween, twoGisRouteBetween } from './buildings';

import './place.css';

interface PlaceLinksProps {
  id: string | null;
  /** Если маршрут уже строится, карта корпуса предлагает ссылку на переход от первого корпуса. */
  routeFrom?: string | null;
  onMap?: () => void;
}

/** Адрес корпуса и выходы в 3D-карту, 2ГИС и Яндекс Карты: маршрут строится в одно нажатие. */
export function PlaceLinks({ id, routeFrom = null, onMap }: PlaceLinksProps) {
  const building = buildingById(id);
  const links = mapLinks(id);
  if (!building || !links) return null;
  const from = routeFrom && routeFrom !== id ? buildingById(routeFrom) : null;
  const yandexRoute = from && id ? routeBetween(from.id, id) : null;
  const tgisRoute = from && id ? twoGisRouteBetween(from.id, id) : null;

  return (
    <span className="place">
      <span className="place__address">
        <Icon name="map" size={13} />
        {building.address ?? building.title}
      </span>

      <span className="place__links">
        {onMap ? (
          <button
            className="place__link place__link--map"
            type="button"
            onClick={onMap}
            aria-label={`Открыть ${building.title} на 3D-карте`}
          >
            3D-карта
          </button>
        ) : null}
        {from && tgisRoute ? (
          <a
            className="place__link place__link--route"
            href={tgisRoute}
            target="_blank"
            rel="noreferrer"
            aria-label={`Маршрут из ${from.title} в ${building.title} в 2ГИС`}
          >
            <Icon name="arrow" size={11} />
            Маршрут 2ГИС
            <Icon name="external" size={11} />
          </a>
        ) : (
          <a
            className="place__link"
            href={links.tgis}
            target="_blank"
            rel="noreferrer"
            aria-label={`${building.title} в 2ГИС`}
          >
            2ГИС
            <Icon name="external" size={11} />
          </a>
        )}
        {from && yandexRoute ? (
          <a
            className="place__link place__link--route"
            href={yandexRoute}
            target="_blank"
            rel="noreferrer"
            aria-label={`Маршрут из ${from.title} в ${building.title} в Яндекс Картах`}
          >
            <Icon name="arrow" size={11} />
            Маршрут Яндекс
            <Icon name="external" size={11} />
          </a>
        ) : (
          <a
            className="place__link"
            href={links.yandex}
            target="_blank"
            rel="noreferrer"
            aria-label={`Маршрут до ${building.title} в Яндекс Картах`}
          >
            Яндекс Карты
            <Icon name="external" size={11} />
          </a>
        )}
      </span>
    </span>
  );
}
