import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import type { ThemeMode } from '@/shared/theme/context';

/* Модель кампуса: загрузка, перекраска под тему и подсветка выбранного корпуса.
   У зданий два примитива (стена и крыша), поэтому материал клонируется у каждого. */

const ACCENT = { light: 0x0b7a37, graphite: 0x2fcb53 } as const;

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

export function loadCampus(): Promise<CampusModel> {
  return new Promise((resolve, reject) => {
    const draco = new DRACOLoader().setDecoderPath('/draco/');
    const loader = new GLTFLoader().setDRACOLoader(draco);

    loader.load(
      '/models/campus.glb',
      (gltf) => {
        draco.dispose();

        const buildings = new Map<string, CampusBuilding>();
        const env: CampusPart[] = [];

        for (const child of gltf.scene.children) {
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

        resolve({ group: gltf.scene, buildings, env });
      },
      undefined,
      () => reject(new Error('Модель кампуса не загрузилась')),
    );
  });
}

/** Светлая тема оставляет цвета модели, графит приглушает их и убирает белые крыши. */
export function applyTheme(model: CampusModel, theme: ThemeMode): void {
  const scale = theme === 'light' ? 1 : 0.42;
  for (const building of model.buildings.values()) {
    for (const part of building.parts) part.material.color.copy(part.base).multiplyScalar(scale);
  }
  for (const part of model.env) part.material.color.copy(part.base).multiplyScalar(theme === 'light' ? 0.98 : 0.3);
}

export function highlight(model: CampusModel, theme: ThemeMode, id: string | null): void {
  const accent = new THREE.Color(ACCENT[theme]);
  const none = new THREE.Color(0x000000);

  for (const [buildingId, building] of model.buildings) {
    const active = buildingId === id;
    for (const part of building.parts) {
      part.material.emissive.copy(active ? accent : none);
      part.material.emissiveIntensity = active ? 0.5 : 0;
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
  model.group.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    const material = node.material as THREE.Material | THREE.Material[];
    if (Array.isArray(material)) material.forEach((item) => item.dispose());
    else material.dispose();
  });
}
