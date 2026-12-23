import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import type { ThemeMode } from '@/shared/theme/context';

import { applyTheme, disposeModel, highlight, loadCampus, routeLine } from './campus';
import type { CampusModel } from './campus';
import { createFlight } from './flight';
import { createRoadLabels } from './roadLabels';
import type { RoadLabelLayer } from './roadLabels';

export interface CampusSceneApi {
  setTheme: (mode: ThemeMode) => void;
  setFocus: (id: string | null) => void;
  setRoute: (pair: [string, string] | null) => void;
  dispose: () => void;
}

interface CampusSceneOptions {
  onPick: (id: string | null, shiftKey: boolean) => void;
  onReady?: () => void;
  onError: (message: string) => void;
}

const ISO = new THREE.Vector3(0.62, 0.92, 0.74).normalize();
const OVERVIEW_POS = new THREE.Vector3(900, 1120, 1080);
const OVERVIEW_TARGET = new THREE.Vector3(0, 20, -20);
const LIMIT = 900;

/* Светлая тема: небо и земля чуть глубже модели, иначе белый кампус сливается с фоном. */
const SKY = { light: 0xe2e9e6, graphite: 0x0b0b0d } as const;
const GROUND = { light: 0xe9eeeb, graphite: 0x121214 } as const;
const ACCENT = { light: 0x0b7a37, graphite: 0x2fcb53 } as const;
/* Ближе этого камера уже разглядывает корпус: подписи улиц на земле стали бы гигантскими. */
const LABEL_MIN_DISTANCE = 800;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Сцена кампуса на чистом three.js: камера, свет, клик по зданию и подлёт по выбору. */
export function createCampusScene(host: HTMLElement, options: CampusSceneOptions): CampusSceneApi {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    /* Без WebGL страница не должна пропадать: остаются список корпусов и понятное сообщение. */
    options.onError('3D-карта не запустилась: браузер не выдал WebGL. Список корпусов работает.');
    return {
      setTheme: () => undefined,
      setFocus: () => undefined,
      setRoute: () => undefined,
      dispose: () => undefined,
    };
  }

  /* На телефоне камера ближе, поле зрения шире, буфер дешевле — иначе город выглядит блёклой картинкой. */
  const narrow = window.innerWidth < 700;
  const overview = OVERVIEW_POS.clone().multiplyScalar(narrow ? 0.74 : 1);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, narrow ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  /* PCFSoftShadowMap убрали в three r187: остаётся PCF, мягкость даёт карта теней 2048. */
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(narrow ? 46 : 40, 1, 2, 6000);
  camera.position.copy(overview);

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
  sun.shadow.mapSize.set(narrow ? 1024 : 1536, narrow ? 1024 : 1536);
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
  let labels: RoadLabelLayer | null = null;
  let dead = false;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const flight = createFlight(camera, controls.target, reduce);

  function paintTheme(next: ThemeMode) {
    theme = next;
    const background = new THREE.Color(SKY[next]);
    scene.background = background;
    /* На телефоне туман начинается раньше: дальние корпуса тонут, ближние читаются объёмнее. */
    scene.fog = new THREE.Fog(background.getHex(), narrow ? 640 : 820, narrow ? 2400 : 2900);
    (ground.material as THREE.MeshStandardMaterial).color.set(GROUND[next]);
    (ring.material as THREE.MeshBasicMaterial).color.set(ACCENT[next]);
    hemi.intensity = next === 'light' ? (narrow ? 1 : 1.15) : 0.5;
    sun.intensity = next === 'light' ? (narrow ? 2.4 : 2.1) : 0.75;
    labels?.setTheme(next);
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
      flight.move(overview, OVERVIEW_TARGET);
      invalidate();
      return;
    }

    const building = model.buildings.get(id);
    if (!building) return;

    const radius = Math.max(building.size.x, building.size.z, 36);
    const distance = clamp(radius * 2.6, 120, 720);

    const position = building.center.clone().addScaledVector(ISO, distance);
    position.y = Math.max(position.y, building.center.y + building.size.y + 60);
    ring.position.set(building.center.x, 0.6, building.center.z);
    ring.scale.setScalar(radius);
    ring.visible = true;
    flight.move(position, building.center);
    invalidate();
  }

  loadCampus()
    .then((loaded) => {
      if (dead) {
        disposeModel(loaded);
        return;
      }
      model = loaded;
      scene.add(loaded.group);
      /* Надписи улиц лежат на дорогах модели и перекрашиваются вместе с темой. */
      labels = createRoadLabels(scene, {
        theme,
        anisotropy: renderer.capabilities.getMaxAnisotropy(),
        scale: narrow ? 1.3 : 1,
        onChange: invalidate,
      });
      paintTheme(theme);
      focusOn(selected);
      paintRoute();
      invalidate();
      options.onReady?.();
    })
    .catch((error: Error) => {
      if (!dead) options.onError(error.message);
    });

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down: { x: number; y: number; touch: boolean } | null = null;
  let longPressTimer: number | null = null;
  let longPressFired = false;

  /** Корпус под точкой экрана; используется и для обычного выбора, и для долгого нажатия. */
  function hitBuilding(clientX: number, clientY: number): string | null {
    if (!model) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const roots = [...model.buildings.values()].map((building) => building.root);
    const hit = raycaster.intersectObjects(roots, true)
      .find((entry) => typeof entry.object.userData.building === 'string');
    return hit ? (hit.object.userData.building as string) : null;
  }

  function stopLongPress() {
    if (longPressTimer !== null) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }

  function onPointerDown(event: PointerEvent) {
    down = { x: event.clientX, y: event.clientY, touch: event.pointerType !== 'mouse' };
    longPressFired = false;
    stopLongPress();
    flight.cancel();
    // На телефоне Shift+клика нет: долгое нажатие на корпус строит маршрут от выбранного.
    if (down.touch) {
      longPressTimer = window.setTimeout(() => {
        longPressTimer = null;
        if (!down || longPressFired) return;
        const id = hitBuilding(down.x, down.y);
        if (!id) return;
        longPressFired = true;
        options.onPick(id, true);
      }, 500);
    }
  }

  function onPointerMove(event: PointerEvent) {
    if (!down || !down.touch) return;
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 10) stopLongPress();
  }

  function onPointerCancel() {
    down = null;
    longPressFired = false;
    stopLongPress();
  }

  /* Колесо — ручной масштаб: подлёт к корпусу сразу уступает управление, иначе камера дёргается. */
  function onWheel() {
    flight.cancel();
    invalidate();
  }

  function onPointerUp(event: PointerEvent) {
    if (!down) return;
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    const touch = down.touch;
    down = null;
    stopLongPress();
    if (longPressFired) {
      longPressFired = false;
      return;
    }
    if (moved > 6 || !model) return;
    options.onPick(hitBuilding(event.clientX, event.clientY), touch ? false : event.shiftKey);
  }

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointercancel', onPointerCancel);
  renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

  let frame = 0;
  let last = performance.now();

  /** Кадр нужен только на движение: полёт камеры, инерция мыши и смена сцены. В покое rAF молчит. */
  function invalidate() {
    if (dead || frame !== 0) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function tick(time: number) {
    frame = 0;
    const delta = Math.min((time - last) / 1000, 0.05);
    last = time;

    const moving = flight.update(delta);

    controls.target.set(
      clamp(controls.target.x, -LIMIT, LIMIT),
      clamp(controls.target.y, 0, 400),
      clamp(controls.target.z, -LIMIT, LIMIT),
    );
    controls.update();
    labels?.setVisible(camera.position.distanceTo(controls.target) >= LABEL_MIN_DISTANCE);
    renderer.render(scene, camera);

    if (moving) invalidate();
  }

  /* Инерция OrbitControls сама просит следующий кадр: без движения события нет — цикл засыпает. */
  controls.addEventListener('change', invalidate);

  const observer = new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width || 1;
    const height = entry.contentRect.height || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    invalidate();
  });
  observer.observe(host);
  invalidate();

  return {
    setTheme: (next) => { paintTheme(next); invalidate(); },
    setFocus: (id) => focusOn(id),
    setRoute: (pair) => { route = pair; paintRoute(); invalidate(); },
    dispose: () => {
      dead = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.removeEventListener('change', invalidate);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      stopLongPress();
      renderer.domElement.removeEventListener('wheel', onWheel);
      controls.dispose();
      if (line) {
        line.geometry.dispose();
        (line.material as THREE.LineBasicMaterial).dispose();
      }
      labels?.dispose();
      if (model) disposeModel(model);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
