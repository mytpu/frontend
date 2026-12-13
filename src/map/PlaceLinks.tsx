import { Icon } from '@/shared/ui/Icon';

import { buildingById, mapLinks } from './buildings';

import './place.css';

interface PlaceLinksProps {
  id: string | null;
  /** Адрес без ссылок — для строк расписания, где важна только подпись места. */
  addressOnly?: boolean;
}

/** Адрес корпуса и выходы в 2ГИС и Яндекс Карты: маршрут строится в одно нажатие. */
export function PlaceLinks({ id, addressOnly = false }: PlaceLinksProps) {
  const building = buildingById(id);
  const links = mapLinks(id);
  if (!building) return null;

  return (
    <span className="place">
      {building.address ? <span className="place__address">{building.address}</span> : null}

      {!addressOnly && links ? (
        <span className="place__links">
          <a
            className="place__link"
            href={links.tgis}
            target="_blank"
            rel="noreferrer"
            aria-label={`${building.title} в 2ГИС`}
          >
            2ГИС
            <Icon name="external" size={12} />
          </a>
          <a
            className="place__link"
            href={links.yandex}
            target="_blank"
            rel="noreferrer"
            aria-label={`Маршрут до ${building.title} в Яндекс Картах`}
          >
            Яндекс Карты
            <Icon name="external" size={12} />
          </a>
        </span>
      ) : null}
    </span>
  );
}
