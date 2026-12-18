import { Skeleton } from '@/shared/ui/Card';

/** Плейсхолдер сцены карты: пока грузится чанк three.js или модель, вместо текста — скелетон. */
export function MapPlaceholder({ label }: { label: string }) {
  return (
    <div className="map__placeholder" role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      <div className="map__placeholder-lines" aria-hidden="true">
        <Skeleton lines={3} />
      </div>
    </div>
  );
}
