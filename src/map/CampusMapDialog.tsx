import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';

import { Dialog } from '@/shared/ui/Dialog';

import { KIND_LABEL, buildingById, buildingHref, floorOf } from './buildings';
import { MapPlaceholder } from './MapPlaceholder';
import { PlaceLinks } from './PlaceLinks';

import './map.css';
import './map-dialog.css';

const CampusMapScene = lazy(() => import('./CampusMapScene').then((module) => ({ default: module.CampusMapScene })));

interface CampusMapDialogProps {
  open: boolean;
  onClose: () => void;
  focus: string | null;
  room?: string;
}

/** Быстрый взгляд на корпус из расписания или доски: та же сцена, но в окне. */
export function CampusMapDialog({ open, onClose, focus, room = '' }: CampusMapDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Кампус" variant="wide" lightDismiss>
      {open ? <Body key={focus ?? 'all'} focus={focus} room={room} onClose={onClose} /> : null}
    </Dialog>
  );
}

interface BodyProps {
  focus: string | null;
  room: string;
  onClose: () => void;
}

/** Ключ по корпусу: выбор приходит из расписания и заново начинается при каждом открытии. */
function Body({ focus, room, onClose }: BodyProps) {
  const [selected, setSelected] = useState<string | null>(focus);
  const active = buildingById(selected);
  const floor = floorOf(room);

  return (
    <div className="map-dialog">
      <div className="map-dialog__stage">
        <Suspense fallback={<MapPlaceholder label="Загружаем 3D-карту…" />}>
          <CampusMapScene focus={selected} route={null} onPick={(id) => setSelected(id)} />
        </Suspense>
      </div>

      <div className="map-dialog__foot">
        <div className="map-dialog__info">
          <p className="map-dialog__meta">
            {active ? active.title : 'Выберите корпус на карте'}
            {active && room ? ` · ауд. ${room}` : ''}
            {floor ? `, ${floor} этаж` : ''}
            {active ? ` · ${KIND_LABEL[active.kind]}` : ''}
          </p>
          {active ? <PlaceLinks id={active.id} /> : null}
        </div>
        <Link className="btn btn--contrast" to={buildingHref(selected ?? '', room)} onClick={onClose}>
          Открыть на весь экран
        </Link>
      </div>
    </div>
  );
}
