import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import type { ThemeMode } from '@/shared/theme/context';

/* Модель кампуса: загрузка, перекраска под тему и подсветка выбранного корпуса.
   У зданий два примитива (стена и крыша), поэтому материал клонируется у каждого. */

const ACCENT = { light: 0x0b7a37, graphite: 0x2fcb53 } as const;
const PALE_TINT = { light: 0x7fd49c, graphite: 0x62cf84 } as const;
const DARK_TINT = { light: 0x075425, graphite: 0x0a6e32 } as const;
const PALE_EMISSIVE = { light: 0x8ae0a6, graphite: 0x45b869 } as const;
const DARK_EMISSIVE = { light: 0x043617, graphite: 0x064d21 } as const;

export interface CampusPart {
  material: THREE.MeshStandardMaterial;
  base: THREE.Color;
}

export interface CampusBuilding {
  root: THREE.Object3D;
  parts: CampusPart[];
  center: THREE.Vector3;
  size: THREE.Vector3;
}

export interface CampusModel {
  group: THREE.Group;
  buildings: Map<string, CampusBuilding>;
  env: CampusPart[];
}

function modelPart(node: THREE.Mesh): CampusPart {
  const material = (node.material as THREE.MeshStandardMaterial).clone();
  node.material = material;
  return { material, base: material.color.clone() };
}

let rawCampus: Promise<THREE.Group> | null = null;

function loadRawCampus(): Promise<THREE.Group> {
  if (rawCampus) return rawCampus;

  rawCampus = new Promise<THREE.Group>((resolve, reject) => {
    const draco = new DRACOLoader().setDecoderPath('/draco/');
    draco.setDecoderConfig({ type: 'wasm' });
    draco.preload();
    const loader = new GLTFLoader().setDRACOLoader(draco);

    loader.load(
      '/models/campus.glb',
      (gltf) => {
        draco.dispose();
        resolve(gltf.scene);
      },
      undefined,
      () => {
        draco.dispose();
        rawCampus = null;
        reject(new Error('Модель кампуса не загрузилась'));
      },
    );
  });

  return rawCampus;
}

/** Фоновый прогрев 3D-модели и декодера Draco до перехода на экран карты. */
export function preloadCampus(): Promise<void> {
  return loadRawCampus().then(() => undefined, () => undefined);
}

function buildCampusModel(template: THREE.Group): CampusModel {
  const group = template.clone(true);
  const buildings = new Map<string, CampusBuilding>();
  const env: CampusPart[] = [];

  for (const child of group.children) {
    const interactive = child.name.startsWith('bldg_') || child.name.startsWith('dorm_');
    const box = new THREE.Box3().setFromObject(child);
    const parts: CampusPart[] = [];

    child.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = interactive;
      node.receiveShadow = true;
      if (interactive) node.userData.building = child.name;
      (interactive ? parts : env).push(modelPart(node));
    });

    if (interactive) {
      buildings.set(child.name, {
        root: child,
        parts,
        center: box.getCenter(new THREE.Vector3()),
        size: box.getSize(new THREE.Vector3()),
      });
    }
  }

  return { group, buildings, env };
}

export function loadCampus(): Promise<CampusModel> {
  return loadRawCampus().then(buildCampusModel);
}

/** Светлая тема оставляет цвета модели, графит приглушает их и убирает белые крыши. */
export function applyTheme(model: CampusModel, theme: ThemeMode): void {
  for (const part of model.env) part.material.color.copy(part.base).multiplyScalar(theme === 'light' ? 0.98 : 0.3);
}

/** Все корпуса кампуса всегда слегка подсвечены бледным оттенком, выбранный — темнее. */
export function highlight(model: CampusModel, theme: ThemeMode, id: string | null): void {
  const baseScale = theme === 'light' ? 1 : 0.48;
  const paleTint = new THREE.Color(PALE_TINT[theme]);
  const darkTint = new THREE.Color(DARK_TINT[theme]);
  const paleEmissive = new THREE.Color(PALE_EMISSIVE[theme]);
  const darkEmissive = new THREE.Color(DARK_EMISSIVE[theme]);

  for (const [buildingId, building] of model.buildings) {
    const active = buildingId === id;
    for (const part of building.parts) {
      part.material.color.copy(part.base).multiplyScalar(baseScale).lerp(active ? darkTint : paleTint, active ? 0.72 : 0.34);
      part.material.emissive.copy(active ? darkEmissive : paleEmissive);
      part.material.emissiveIntensity = active ? 0.22 : 0.14;
    }
  }
}

/** Дуга между корпусами: линия выше крыш, чтобы её не перекрывали соседние дома. */
export function routeLine(model: CampusModel, theme: ThemeMode, from: string | null, to: string | null): THREE.Line | null {
  const a = from ? model.buildings.get(from) : null;
  const b = to ? model.buildings.get(to) : null;
  if (!a || !b) return null;

  const start = a.center.clone().setY(6);
  const end = b.center.clone().setY(6);
  const middle = start.clone().add(end).multiplyScalar(0.5).setY(Math.max(start.distanceTo(end) * 0.28, 90));
  const points = new THREE.QuadraticBezierCurve3(start, middle, end).getPoints(48);

  return new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: ACCENT[theme], transparent: true, opacity: 0.85 }),
  );
}

export function disposeModel(model: CampusModel): void {
  /* Геометрии принадлежат общему кэшу loadRawCampus(), поэтому освобождаем только клонированные материалы. */
  model.group.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const material = node.material as THREE.Material | THREE.Material[];
    if (Array.isArray(material)) material.forEach((item) => item.dispose());
    else material.dispose();
  });
}
