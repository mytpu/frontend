import { Icon } from '@/shared/ui/Icon';

import { buildingById, mapLinks } from './buildings';

import './place.css';

interface PlaceLinksProps {
  id: string | null;
}

/** Адрес корпуса и выходы в 2ГИС и Яндекс Карты: маршрут строится в одно нажатие. */
export function PlaceLinks({ id }: PlaceLinksProps) {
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
