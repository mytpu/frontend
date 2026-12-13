import * as THREE from 'three';

/** Подлёт камеры к корпусу: экспоненциальное сглаживание, кадры нужны только пока летим. */
export function createFlight(
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
  reduce: MediaQueryList,
) {
  const position = new THREE.Vector3();
  const look = new THREE.Vector3();
  let active = false;

  return {
    move(to: THREE.Vector3, lookAt: THREE.Vector3) {
      position.copy(to);
      look.copy(lookAt);
      active = true;
    },

    cancel() {
      active = false;
    },

    /** true, пока камера не дошла до цели: по нему сцена просит следующий кадр. */
    update(delta: number): boolean {
      if (!active) return false;

      const factor = reduce.matches ? 1 : 1 - Math.exp(-delta * 3.2);
      camera.position.lerp(position, factor);
      target.lerp(look, factor);
      if (camera.position.distanceToSquared(position) >= 4) return true;

      camera.position.copy(position);
      target.copy(look);
      active = false;
      return false;
    },
  };
}
