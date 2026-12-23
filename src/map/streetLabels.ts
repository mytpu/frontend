import * as THREE from 'three';

import { STREET_LABELS } from './streets';

/* Подписи улиц поверх 3D-сцены: якорь проецируется в экранные координаты на каждом кадре.
   Подпись — обычный HTML, поэтому она остаётся чёткой при любом масштабе и красится токенами темы. */

export interface StreetLabelLayer {
  update: (camera: THREE.PerspectiveCamera, width: number, height: number) => void;
  dispose: () => void;
}

interface LabelItem {
  el: HTMLSpanElement;
  x: number;
  z: number;
  width: number;
  height: number;
  sx: number;
  sy: number;
  onScreen: boolean;
}

interface StreetGroup {
  rank: number;
  items: LabelItem[];
}

/** Высота якоря над землёй: подпись лежит на дороге, а не в плоскости земли. */
const ANCHOR_Y = 1.5;
/** Зазор между подписями в экранных пикселях. */
const MARGIN = 2;

export function createStreetLabels(host: HTMLElement, onChange?: () => void): StreetLabelLayer {
  let dead = false;

  const layer = document.createElement('div');
  layer.className = 'map-labels';

  /* Одна группа — одна улица. При наезде подписей улица сначала получает одну видимую подпись
     (первую, что поместилась), и только потом показываются её повторы в свободных местах. */
  const groups: StreetGroup[] = [];
  const byName = new Map<string, StreetGroup>();

  [...STREET_LABELS]
    .sort((a, b) => a.rank - b.rank)
    .forEach((label) => {
      const el = document.createElement('span');
      el.className = 'map-label';
      el.textContent = label.name;
      el.setAttribute('aria-hidden', 'true');
      layer.append(el);

      let group = byName.get(label.name);
      if (!group) {
        group = { rank: label.rank, items: [] };
        byName.set(label.name, group);
        groups.push(group);
      }
      group.items.push({ el, x: label.x, z: label.z, width: 0, height: 0, sx: 0, sy: 0, onScreen: false });
    });

  groups.sort((a, b) => a.rank - b.rank);

  const items = groups.flatMap((group) => group.items);

  /* Атрибуция данных: названия и положение улиц взяты из OpenStreetMap. */
  const credit = document.createElement('a');
  credit.className = 'map-credit';
  credit.href = 'https://www.openstreetmap.org/copyright';
  credit.target = '_blank';
  credit.rel = 'noreferrer';
  credit.textContent = '© OpenStreetMap';
  layer.append(credit);

  host.append(layer);

  function remeasure() {
    if (dead) return;
    for (const item of items) {
      item.width = item.el.offsetWidth;
      item.height = item.el.offsetHeight;
    }
  }

  /* Onest приходит с Google Fonts: после загрузки ширина подписей меняется на пару пикселей. */
  const onFonts = () => {
    if (dead) return;
    remeasure();
    onChange?.();
  };
  remeasure();
  document.fonts?.addEventListener('loadingdone', onFonts);
  void document.fonts?.ready.then(onFonts);

  const point = new THREE.Vector3();
  const placed: [number, number, number, number][] = [];
  const shown = new Set<LabelItem>();

  function fits(item: LabelItem) {
    const left = item.sx - item.width / 2;
    const top = item.sy - item.height / 2;
    const right = left + item.width;
    const bottom = top + item.height;
    for (const rect of placed) {
      if (left < rect[2] + MARGIN && right > rect[0] - MARGIN && top < rect[3] + MARGIN && bottom > rect[1] - MARGIN) {
        return false;
      }
    }
    placed.push([left, top, right, bottom]);
    return true;
  }

  function place(item: LabelItem) {
    shown.add(item);
    item.el.style.transform = `translate3d(${item.sx.toFixed(1)}px, ${item.sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
  }

  function update(camera: THREE.PerspectiveCamera, width: number, height: number) {
    placed.length = 0;
    shown.clear();

    for (const item of items) {
      point.set(item.x, ANCHOR_Y, item.z).project(camera);
      item.onScreen = point.z > -1 && point.z < 1 && Math.abs(point.x) <= 1.02 && Math.abs(point.y) <= 1.02;
      item.sx = (point.x * 0.5 + 0.5) * width;
      item.sy = (-point.y * 0.5 + 0.5) * height;
    }

    /* Первый проход: каждой улице — одна подпись, той, что не наезжает на уже поставленные. */
    for (const group of groups) {
      for (const item of group.items) {
        if (!item.onScreen) continue;
        if (fits(item)) {
          place(item);
          break;
        }
      }
    }

    /* Второй проход: повторы вдоль длинных улиц, если осталось место. */
    for (const group of groups) {
      for (const item of group.items) {
        if (!item.onScreen || shown.has(item)) continue;
        if (fits(item)) place(item);
      }
    }

    for (const item of items) {
      item.el.style.visibility = shown.has(item) ? 'visible' : 'hidden';
    }
  }

  return {
    update,
    dispose: () => {
      dead = true;
      document.fonts?.removeEventListener('loadingdone', onFonts);
      layer.remove();
    },
  };
}
