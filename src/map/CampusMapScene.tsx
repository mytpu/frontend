import { useEffect, useRef, useState } from 'react';

import { useTheme } from '@/shared/theme/useTheme';

import { MapPlaceholder } from './MapPlaceholder';
import { createCampusScene } from './scene';
import type { CampusSceneApi } from './scene';

interface CampusMapSceneProps {
  focus: string | null;
  route: [string, string] | null;
  onPick: (id: string | null, shiftKey: boolean) => void;
}

/** Обёртка над three.js: сцена создаётся один раз, дальше её настраивают пропсы. */
export function CampusMapScene({ focus, route, onPick }: CampusMapSceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<CampusSceneApi | null>(null);
  const pick = useRef(onPick);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { mode } = useTheme();

  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;

    const scene = createCampusScene(element, {
      onPick: (id, shiftKey) => pick.current(id, shiftKey),
      onReady: () => setReady(true),
      onError: (message) => setError(message),
    });
    api.current = scene;

    return () => {
      api.current = null;
      scene.dispose();
    };
  }, []);

  useEffect(() => {
    api.current?.setTheme(mode);
  }, [mode]);

  useEffect(() => {
    api.current?.setFocus(focus);
  }, [focus]);

  useEffect(() => {
    api.current?.setRoute(route);
  }, [route]);

  return (
    <div className="map-scene" ref={host} role="application" aria-label="3D-карта кампуса">
      {!ready && !error ? <MapPlaceholder label="Загружаем 3D-модель…" /> : null}
      {error ? <p className="map-scene__error">{error}</p> : null}
      <a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        © OpenStreetMap
      </a>
    </div>
  );
}
