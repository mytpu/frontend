/* MetaBalls (React Bits): чистая математика — где шары хотят быть и как они деформируются. */

import { VISIBLE, clamp, easeInOut, easeOut } from './meta-balls-core';
import type { Ball, Body, Look, MetaBallsSettings } from './meta-balls-core';

export interface Size {
  width: number;
  height: number;
}

/** Насколько шар проявился после интро: у покоя время бесконечное. */
export const presence = (clock: number, introAt: number): Look => {
  if (introAt < 0) return { size: 1, time: Infinity };
  const t = clock - introAt;
  return { size: easeOut(t / 0.5), time: t };
};

/** Задержка выхода каждого шара своя — облако собирается волной. */
export const release = (ball: Ball, look: Look) =>
  look.time === Infinity ? 1 : easeInOut((look.time - ball.delay) / 1.15);

/** Куда шар тянется в текущем режиме движения. */
export const anchor = (
  ball: Ball,
  settings: MetaBallsSettings,
  spread: number,
  phase: number,
  view: Size,
): [number, number] => {
  const halfWidth = (settings.animationSize * view.width) / view.height / 2;
  const halfHeight = settings.animationSize / 2;
  const clump = Math.min(1.25, settings.clumpFactor);

  if (settings.motion === 'lava') {
    const cycle = Math.sin(phase * ball.rise * 1.6 + ball.start);
    const x =
      ball.lane * halfWidth * 0.8 * clump + Math.sin(phase * 0.5 * ball.rise + ball.sway) * halfWidth * 0.06;
    const y = Math.sign(cycle) * Math.pow(Math.abs(cycle), 0.55) * halfHeight * 0.9;
    return [x * spread, y * spread];
  }

  if (settings.motion === 'drift') {
    const x = Math.sin(phase * ball.rise * 0.9 + ball.start) * halfWidth * 0.84 * clump;
    const y = Math.sin(phase * ball.rate * 1.3 + ball.sway) * halfHeight * 0.78 * clump;
    return [x * spread, y * spread];
  }

  const t = phase * ball.rate;
  const angle = ball.start + t;
  return [
    Math.cos(angle) * ball.reach * settings.clumpFactor * spread,
    Math.sin(angle + t * ball.toggle) * ball.reach * settings.clumpFactor * spread,
  ];
};

/** Растяжение по скорости: быстро летит — сильнее вытянут. */
export const deform = (body: Body, h: number, settings: MetaBallsSettings) => {
  const speed = Math.hypot(body.vx, body.vy);
  const amount = 0.6 * settings.stretch * Math.tanh(speed / 14);
  let ta = 0;
  let tb = 0;
  if (speed > 1e-4) {
    ta = (amount * (body.vx * body.vx - body.vy * body.vy)) / (speed * speed);
    tb = (amount * 2 * body.vx * body.vy) / (speed * speed);
  }
  const omega = 13;
  const zeta = 0.85 - 0.68 * clamp(settings.wobble, 0, 1);
  body.va += (omega * omega * (ta - body.a) - 2 * zeta * omega * body.va) * h;
  body.vb += (omega * omega * (tb - body.b) - 2 * zeta * omega * body.vb) * h;
  body.a += body.va * h;
  body.b += body.vb * h;
};

/** gooeyness превращается в гамму и порог поля — так шары слипаются или расходятся. */
export const bridge = (settings: MetaBallsSettings) => {
  const goo = clamp(settings.gooeyness, 0, 1);
  const gamma = goo < 0.5 ? 1 + (0.5 - goo) * 1.2 : 1 - (goo - 0.5) * 0.5;
  return { gamma, threshold: Math.pow(1.3, gamma), reach: Math.pow(2, 0.5 / gamma) };
};

/** Эллипс деформации в виде матрицы 2×2 — её читает шейдер. */
export const shapeOf = (body: Body, out: Float32Array, offset: number) => {
  const m = Math.hypot(body.a, body.b);
  const c = Math.cosh(m);
  const k = m > 1e-6 ? Math.sinh(m) / m : 1;
  out[offset] = c - k * body.a;
  out[offset + 1] = -k * body.b;
  out[offset + 2] = c + k * body.a;
  out[offset + 3] = 0;
};

/** Расстояние до курсора, на котором шар начинает тянуться к нему. */
export const cursorReach = (settings: MetaBallsSettings, look: Look, pulse: number) =>
  settings.cursorBallSize * VISIBLE * look.size * (1 + pulse);
