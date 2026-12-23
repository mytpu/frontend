import * as THREE from 'three';

import type { ThemeMode } from '@/shared/theme/context';

import { STREET_LABELS } from './streets';
import type { StreetLabel } from './streets';

/* Надписи улиц лежат на дорогах, как на обычной карте: плоскость с текстом на земле,
   повёрнутая вдоль улицы. Текстура рисуется в canvas и перекрашивается вместе с темой. */

export interface RoadLabelLayer {
  setTheme: (mode: ThemeMode) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

interface LabelItem {
  label: StreetLabel;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
}

interface LabelTexture {
  texture: THREE.CanvasTexture;
  /** Отношение ширины текста к высоте плоскости. */
  aspect: number;
}

/** Высота плоскости подписи в единицах модели (≈ метры); текст занимает 64/80 её высоты. */
const PLANE_HEIGHT = 26;
const FONT_PX = 64;
const CANVAS_HEIGHT = 80;
const PAD_X = 18;
/** Чуть выше земли: подпись — часть дороги, но не спорит с её плоскостью. */
const Y = 0.8;

const COLORS: Record<ThemeMode, { fill: string; halo: string }> = {
  light: { fill: '#1e1e1e', halo: '#f3f5f6' },
  graphite: { fill: '#f4f4f5', halo: '#0c0c0e' },
};

const FONT = `700 ${FONT_PX}px Onest, Arial, sans-serif`;

/** Рисует название в canvas: обводка цветом подложки, затем заливка цветом текста. */
function drawLabel(name: string, mode: ThemeMode): { canvas: HTMLCanvasElement; aspect: number } {
  const text = name.toUpperCase();
  const canvas = document.createElement('canvas');
  const probe = canvas.getContext('2d');
  if (!probe) return { canvas, aspect: 1 };

  probe.font = FONT;
  const width = Math.ceil(probe.measureText(text).width) + PAD_X * 2;
  canvas.width = width;
  canvas.height = CANVAS_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, aspect: 1 };
  ctx.font = FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = FONT_PX * 0.07;
  ctx.strokeStyle = COLORS[mode].halo;
  ctx.strokeText(text, width / 2, CANVAS_HEIGHT / 2 + 2);
  ctx.fillStyle = COLORS[mode].fill;
  ctx.fillText(text, width / 2, CANVAS_HEIGHT / 2 + 2);
  return { canvas, aspect: width / CANVAS_HEIGHT };
}

export function createRoadLabels(
  scene: THREE.Scene,
  options: { theme: ThemeMode; anisotropy: number; scale?: number; onChange?: () => void },
): RoadLabelLayer {
  let dead = false;
  let theme: ThemeMode = options.theme;
  const planeHeight = PLANE_HEIGHT * (options.scale ?? 1);
  const cache = new Map<string, LabelTexture>();
  const geometry = new THREE.PlaneGeometry(1, 1);
  const group = new THREE.Group();
  scene.add(group);

  const items: LabelItem[] = STREET_LABELS.map((label) => {
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(label.x, Y, label.z);
    /* Сначала кладём плоскость на землю (X — вдоль улицы, Y — вверх текста), затем
       поворачиваем вокруг вертикали: направление строки берём из якоря. */
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(-Math.PI / 2, Math.atan2(-label.dz, label.dx), 0);
    mesh.renderOrder = 1;
    group.add(mesh);
    return { label, mesh };
  });

  function textureFor(name: string, mode: ThemeMode): LabelTexture {
    const key = `${mode}|${name}`;
    const cached = cache.get(key);
    if (cached) return cached;

    const { canvas, aspect } = drawLabel(name, mode);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = options.anisotropy;
    const entry = { texture, aspect };
    cache.set(key, entry);
    return entry;
  }

  function paint() {
    for (const item of items) {
      const entry = textureFor(item.label.name, theme);
      item.mesh.material.map = entry.texture;
      item.mesh.material.needsUpdate = true;
      item.mesh.scale.set(planeHeight * entry.aspect, planeHeight, 1);
    }
  }

  paint();

  /* Onest приходит с Google Fonts: после его загрузки перерисовываем текстуры. */
  const onFonts = () => {
    if (dead) return;
    for (const entry of cache.values()) entry.texture.dispose();
    cache.clear();
    for (const item of items) {
      item.mesh.material.map = null;
      item.mesh.material.needsUpdate = true;
    }
    paint();
    options.onChange?.();
  };
  document.fonts?.addEventListener('loadingdone', onFonts);
  void document.fonts?.ready.then(onFonts);

  return {
    setTheme: (mode) => {
      if (dead || mode === theme) return;
      theme = mode;
      paint();
    },
    setVisible: (visible) => {
      group.visible = visible;
    },
    dispose: () => {
      dead = true;
      document.fonts?.removeEventListener('loadingdone', onFonts);
      for (const entry of cache.values()) entry.texture.dispose();
      cache.clear();
      for (const item of items) {
        item.mesh.material.dispose();
      }
      scene.remove(group);
      geometry.dispose();
    },
  };
}
