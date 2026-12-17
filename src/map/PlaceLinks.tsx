import { Icon } from '@/shared/ui/Icon';

import { buildingById, mapLinks } from './buildings';

import './place.css';

interface PlaceLinksProps {
  id: string | null;
  onMap?: () => void;
}

/** Адрес корпуса и выходы в 3D-карту, 2ГИС и Яндекс Карты: маршрут строится в одно нажатие. */
export function PlaceLinks({ id, onMap }: PlaceLinksProps) {
  const building = buildingById(id);
  const links = mapLinks(id);
  if (!building || !links) return null;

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
      </span>
    </span>
  );
}
