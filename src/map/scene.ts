import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import type { ThemeMode } from '@/shared/theme/context';

import { applyTheme, disposeModel, highlight, loadCampus, routeLine } from './campus';
import type { CampusModel } from './campus';

export interface CampusSceneApi {
  setTheme: (mode: ThemeMode) => void;
  setFocus: (id: string | null) => void;
  setRoute: (pair: [string, string] | null) => void;
  dispose: () => void;
}

interface CampusSceneOptions {
  onPick: (id: string | null) => void;
  onError: (message: string) => void;
}

const ISO = new THREE.Vector3(0.62, 0.92, 0.74).normalize();
const OVERVIEW_POS = new THREE.Vector3(900, 1120, 1080);
const OVERVIEW_TARGET = new THREE.Vector3(0, 20, -20);
const LIMIT = 900;

const SKY = { light: 0xeef2f0, graphite: 0x0b0b0d } as const;
const GROUND = { light: 0xf3f5f6, graphite: 0x121214 } as const;
const ACCENT = { light: 0x0b7a37, graphite: 0x2fcb53 } as const;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Сцена кампуса на чистом three.js: камера, свет, клик по зданию и подлёт по выбору. */
export function createCampusScene(host: HTMLElement, options: CampusSceneOptions): CampusSceneApi {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 2, 6000);
  camera.position.copy(OVERVIEW_POS);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 50;
  controls.maxDistance = 1600;
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = Math.PI / 2.25;
  controls.target.copy(OVERVIEW_TARGET);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(3400, 3400),
    new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const hemi = new THREE.HemisphereLight(0xffffff, 0xdfe6e2, 1.1);
  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.position.set(640, 920, 420);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -1300, right: 1300, top: 1300, bottom: -1300, near: 100, far: 2800 });
  sun.shadow.bias = -0.0004;
  scene.add(hemi, sun);

  /* Кольцо у выбранного корпуса: подсветка основания без перекраски геометрии. */
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.12, 1.4, 64),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);

  let model: CampusModel | null = null;
  let theme: ThemeMode = 'light';
  let selected: string | null = null;
  let route: [string, string] | null = null;
  let line: THREE.Line | null = null;
  let dead = false;

  const flightPos = new THREE.Vector3().copy(OVERVIEW_POS);
  const flightTarget = new THREE.Vector3().copy(OVERVIEW_TARGET);
  let flying = false;

  function paintTheme(next: ThemeMode) {
    theme = next;
    const background = new THREE.Color(SKY[next]);
    scene.background = background;
    scene.fog = new THREE.Fog(background.getHex(), 820, 2900);
    (ground.material as THREE.MeshStandardMaterial).color.set(GROUND[next]);
    (ring.material as THREE.MeshBasicMaterial).color.set(ACCENT[next]);
    hemi.intensity = next === 'light' ? 1.15 : 0.5;
    sun.intensity = next === 'light' ? 2.1 : 0.75;
    if (model) {
      applyTheme(model, next);
      highlight(model, next, selected);
    }
  }

  function paintRoute() {
    if (line) {
      scene.remove(line);
      line.geometry.dispose();
      (line.material as THREE.LineBasicMaterial).dispose();
      line = null;
    }
    if (!model || !route) return;
    line = routeLine(model, theme, route[0], route[1]);
    if (line) scene.add(line);
  }

  function focusOn(id: string | null) {
    selected = id;
    if (model) highlight(model, theme, id);
    if (!model || !id) {
      ring.visible = false;
      flightPos.copy(OVERVIEW_POS);
      flightTarget.copy(OVERVIEW_TARGET);
      flying = true;
      return;
    }

    const building = model.buildings.get(id);
    if (!building) return;

    const radius = Math.max(building.size.x, building.size.z, 36);
    const distance = clamp(radius * 2.6, 120, 720);

    flightTarget.copy(building.center);
    flightPos.copy(building.center).addScaledVector(ISO, distance);
    flightPos.y = Math.max(flightPos.y, building.center.y + building.size.y + 60);
    ring.position.set(building.center.x, 0.6, building.center.z);
    ring.scale.setScalar(radius);
    ring.visible = true;
    flying = true;
  }

  loadCampus()
    .then((loaded) => {
      if (dead) {
        disposeModel(loaded);
        return;
      }
      model = loaded;
      scene.add(loaded.group);
      paintTheme(theme);
      focusOn(selected);
      paintRoute();
    })
    .catch((error: Error) => options.onError(error.message));

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down: { x: number; y: number } | null = null;

  function onPointerDown(event: PointerEvent) {
    down = { x: event.clientX, y: event.clientY };
    flying = false;
  }

  function onPointerUp(event: PointerEvent) {
    if (!down) return;
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    down = null;
    if (moved > 6 || !model) return;

    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);

    const roots = [...model.buildings.values()].map((building) => building.root);
    const hit = raycaster.intersectObjects(roots, true).find((entry) => typeof entry.object.userData.building === 'string');
    options.onPick(hit ? (hit.object.userData.building as string) : null);
  }

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let last = performance.now();

  function tick(time: number) {
    const delta = Math.min((time - last) / 1000, 0.05);
    last = time;

    if (flying) {
      const factor = reduce.matches ? 1 : 1 - Math.exp(-delta * 3.2);
      camera.position.lerp(flightPos, factor);
      controls.target.lerp(flightTarget, factor);
      if (camera.position.distanceToSquared(flightPos) < 4) flying = false;
    }

    controls.target.set(
      clamp(controls.target.x, -LIMIT, LIMIT),
      clamp(controls.target.y, 0, 400),
      clamp(controls.target.z, -LIMIT, LIMIT),
    );
    controls.update();
    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  }

  const observer = new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width || 1;
    const height = entry.contentRect.height || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  });
  observer.observe(host);
  frame = requestAnimationFrame(tick);

  return {
    setTheme: (next) => paintTheme(next),
    setFocus: (id) => focusOn(id),
    setRoute: (pair) => {
      route = pair;
      paintRoute();
    },
    dispose: () => {
      dead = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      if (line) {
        line.geometry.dispose();
        (line.material as THREE.LineBasicMaterial).dispose();
      }
      if (model) disposeModel(model);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
