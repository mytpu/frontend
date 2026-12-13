/* MetaBalls (React Bits): WebGL2-цикл, физика шаров и отрисовка. Компонент только держит canvas. */

import {
  FRAGMENT,
  MAX_BALLS,
  SLOTS,
  VARIANTS,
  VERTEX,
  VISIBLE,
  clamp,
  compile,
  createBall,
  easeInOut,
  smoothstep,
  toRgb,
} from './meta-balls-core';
import type { Look, MetaBallsSettings } from './meta-balls-core';
import { anchor, bridge, cursorReach, deform, presence, release, shapeOf } from './meta-balls-motion';

export interface MetaBallsEngine {
  refresh: () => void;
  dispose: () => void;
}

/** Поднимает движок на готовый canvas. null — если WebGL2 в браузере недоступен. */
export function createMetaBalls(
  canvas: HTMLCanvasElement,
  container: HTMLElement,
  getSettings: () => MetaBallsSettings,
): MetaBallsEngine | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) return null;

  const program = gl.createProgram() as WebGLProgram;
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.bindAttribLocation(program, 0, 'position');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const loc = {
    resolution: uniform('uResolution'),
    scale: uniform('uScale'),
    balls: uniform('uBalls'),
    shapes: uniform('uShapes'),
    count: uniform('uCount'),
    gamma: uniform('uGamma'),
    threshold: uniform('uThreshold'),
    color: uniform('uColor'),
    cursorColor: uniform('uCursorColor'),
    variant: uniform('uVariant'),
    line: uniform('uLine'),
    spacing: uniform('uSpacing'),
    rings: uniform('uRings'),
    opaque: uniform('uOpaque'),
  };

  const ballData = new Float32Array(SLOTS * 4);
  const shapeData = new Float32Array(SLOTS * 4);
  const balls = Array.from({ length: MAX_BALLS }, (_, index) => createBall(index));
  const idle = createBall(MAX_BALLS + 7);
  const cursor = { x: 0, y: 0, vx: 0, vy: 0, a: 0, b: 0, va: 0, vb: 0, pulse: 0, pulseVelocity: 0, ready: false };
  const pointer = { x: 0, y: 0, inside: false };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = { width: 1, height: 1, ratio: 1 };
  const colors = new Map<string, [number, number, number]>();
  const rgb = (value: string) => {
    if (!colors.has(value)) colors.set(value, toRgb(value));
    return colors.get(value) as [number, number, number];
  };
  let phase = 0;
  let clock = 0;
  let introAt = getSettings().intro && !reduced ? 0 : -1;
  let visible = true;
  let raf = 0;
  let last = 0;
  let dirty = true;

  let resizePending = false;
  const applyResize = () => {
    const rect = container.getBoundingClientRect();
    const settings = getSettings();
    const ratio = Math.max(0.5, Math.min(settings.dpr ?? window.devicePixelRatio ?? 1, 2));
    view.width = Math.max(1, rect.width);
    view.height = Math.max(1, rect.height);
    view.ratio = ratio;
    canvas.width = Math.max(1, Math.round(view.width * ratio));
    canvas.height = Math.max(1, Math.round(view.height * ratio));
    gl.viewport(0, 0, canvas.width, canvas.height);
    dirty = true;
  };

  const resize = () => {
    resizePending = true;
    start();
  };

  const toWorld = (clientX: number, clientY: number) => {
    const rect = container.getBoundingClientRect();
    const scale = getSettings().animationSize / Math.max(1, rect.height);
    return {
      x: (clientX - rect.left - rect.width / 2) * scale,
      y: (rect.top + rect.height / 2 - clientY) * scale,
      inside: clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom,
    };
  };

  const step = (h: number, settings: MetaBallsSettings, count: number, look: Look) => {
    const { reach } = bridge(settings);
    const pull = 36 * clamp(settings.stickiness, 0, 1);
    const cursorRadius = cursorReach(settings, look, cursor.pulse);
    phase += h * settings.speed;

    for (let i = 0; i < count; i++) {
      const ball = balls[i];
      const [x, y] = anchor(ball, settings, release(ball, look), phase, view);
      ball.avx = clamp((x - ball.ax) / h, -40, 40);
      ball.avy = clamp((y - ball.ay) / h, -40, 40);
      ball.ax = x;
      ball.ay = y;
      ball.fx = 20 * (x - ball.x) - 5.4 * (ball.vx - ball.avx);
      ball.fy = 20 * (y - ball.y) - 5.4 * (ball.vy - ball.avy);
    }

    for (let i = 0; i < count; i++) {
      const p = balls[i];
      const rp = p.radius * VISIBLE * look.size;
      for (let j = i + 1; j < count; j++) {
        const q = balls[j];
        const rq = q.radius * VISIBLE * look.size;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const distance = Math.hypot(dx, dy) || 1e-4;
        const far = (rp + rq) * reach;
        if (distance >= far) continue;
        const core = (rp + rq) * 0.62;
        let force;
        if (distance < core) force = -60 * (core - distance);
        else {
          const t = (distance - core) / (far - core);
          force = pull * Math.min(rp, rq) * smoothstep(0, 0.6, t) * (1 - smoothstep(0.82, 1, t));
        }
        const nx = dx / distance;
        const ny = dy / distance;
        const mp = rp * rp + 0.05;
        const mq = rq * rq + 0.05;
        p.fx += (nx * force) / mp;
        p.fy += (ny * force) / mp;
        q.fx -= (nx * force) / mq;
        q.fy -= (ny * force) / mq;
      }
      const dx = cursor.x - p.x;
      const dy = cursor.y - p.y;
      const distance = Math.hypot(dx, dy) || 1e-4;
      const far = (rp + cursorRadius) * reach;
      if (distance < far) {
        const core = (rp + cursorRadius) * 0.62;
        let force;
        if (distance < core) force = -140 * (core - distance);
        else {
          const t = (distance - core) / (far - core);
          force = pull * 0.6 * rp * smoothstep(0, 0.6, t) * (1 - smoothstep(0.82, 1, t));
        }
        p.fx += ((dx / distance) * force) / (rp * rp + 0.05);
        p.fy += ((dy / distance) * force) / (rp * rp + 0.05);
      }
    }

    for (let i = 0; i < count; i++) {
      const ball = balls[i];
      ball.vx += ball.fx * h;
      ball.vy += ball.fy * h;
      ball.x += ball.vx * h;
      ball.y += ball.vy * h;
      deform(ball, h, settings);
      if (!Number.isFinite(ball.x + ball.y + ball.vx + ball.vy + ball.a + ball.b + ball.va + ball.vb)) {
        Object.assign(ball, { x: ball.ax, y: ball.ay, vx: 0, vy: 0, a: 0, b: 0, va: 0, vb: 0 });
      }
    }
  };

  const moveCursor = (dt: number, settings: MetaBallsSettings, look: Look) => {
    let tx: number;
    let ty: number;
    if (pointer.inside && settings.enableMouseInteraction) {
      tx = pointer.x;
      ty = pointer.y;
    } else {
      const out = look.time === Infinity ? 1 : easeInOut((look.time - 0.75) / 1.3);
      if (settings.motion === 'lava' || settings.motion === 'drift') {
        [tx, ty] = anchor(idle, settings, out, phase, view);
      } else {
        const halfWidth = (settings.animationSize * view.width) / view.height / 2;
        const halfHeight = settings.animationSize / 2;
        tx = Math.cos(clock * settings.speed) * halfWidth * 0.3 * out;
        ty = Math.sin(clock * settings.speed) * halfHeight * 0.3 * out;
      }
    }
    if (!cursor.ready) {
      cursor.x = tx;
      cursor.y = ty;
      cursor.ready = true;
    }
    const follow = 1 - Math.pow(1 - clamp(settings.hoverSmoothness, 0.001, 1), dt * 60);
    const nx = cursor.x + (tx - cursor.x) * follow;
    const ny = cursor.y + (ty - cursor.y) * follow;
    const blend = 1 - Math.exp(-dt / 0.05);
    cursor.vx += ((nx - cursor.x) / Math.max(dt, 1e-4) - cursor.vx) * blend;
    cursor.vy += ((ny - cursor.y) / Math.max(dt, 1e-4) - cursor.vy) * blend;
    cursor.x = nx;
    cursor.y = ny;
  };

  const burst = (x: number, y: number) => {
    const settings = getSettings();
    const count = clamp(Math.round(settings.ballCount), 0, MAX_BALLS);
    const radius = settings.animationSize * 0.45;
    for (let i = 0; i < count; i++) {
      const ball = balls[i];
      const dx = ball.x - x;
      const dy = ball.y - y;
      const distance = Math.hypot(dx, dy) || 1e-4;
      if (distance > radius) continue;
      const falloff = Math.pow(1 - distance / radius, 1.2);
      const kick = 72 * falloff;
      ball.vx += (dx / distance) * kick - (dy / distance) * kick * 0.3;
      ball.vy += (dy / distance) * kick + (dx / distance) * kick * 0.3;
    }
    cursor.pulseVelocity += 9;
  };

  const draw = () => {
    const settings = getSettings();
    const count = clamp(Math.round(settings.ballCount), 0, MAX_BALLS);
    const look = presence(clock, introAt);
    const { gamma, threshold } = bridge(settings);
    for (let i = 0; i < count; i++) {
      const ball = balls[i];
      const radius = ball.radius * look.size;
      ballData[i * 4] = ball.x;
      ballData[i * 4 + 1] = ball.y;
      ballData[i * 4 + 2] = radius * radius;
      ballData[i * 4 + 3] = 0;
      shapeOf(ball, shapeData, i * 4);
    }
    const cursorRadius = settings.cursorBallSize * look.size * (1 + cursor.pulse);
    ballData[count * 4] = cursor.x;
    ballData[count * 4 + 1] = cursor.y;
    ballData[count * 4 + 2] = cursorRadius * cursorRadius;
    ballData[count * 4 + 3] = 1;
    shapeOf(cursor, shapeData, count * 4);

    gl.uniform2f(loc.resolution, canvas.width, canvas.height);
    gl.uniform1f(loc.scale, settings.animationSize / canvas.height);
    gl.uniform4fv(loc.balls, ballData);
    gl.uniform4fv(loc.shapes, shapeData);
    gl.uniform1i(loc.count, count + 1);
    gl.uniform1f(loc.gamma, gamma);
    gl.uniform1f(loc.threshold, threshold);
    gl.uniform3fv(loc.color, rgb(settings.color));
    gl.uniform3fv(loc.cursorColor, rgb(settings.cursorBallColor));
    gl.uniform1i(loc.variant, VARIANTS[settings.variant] ?? 0);
    gl.uniform1f(loc.line, Math.max(0.25, settings.lineWidth) * view.ratio);
    gl.uniform1f(loc.spacing, 0.28);
    gl.uniform1f(loc.rings, clamp(Math.round(settings.rings), 0, 12));
    gl.uniform1f(loc.opaque, settings.enableTransparency ? 0 : 1);
    gl.clearColor(0, 0, 0, settings.enableTransparency ? 0 : 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    dirty = false;
  };

  const frame = (now: number) => {
    raf = 0;
    if (resizePending) {
      resizePending = false;
      applyResize();
    }
    if (!visible) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
    last = now;
    const settings = getSettings();
    if (!settings.paused && dt > 1e-4) {
      clock += dt;
      const count = clamp(Math.round(settings.ballCount), 0, MAX_BALLS);
      const look = presence(clock, introAt);
      moveCursor(dt, settings, look);
      const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
      for (let i = 0; i < steps; i++) step(dt / steps, settings, count, look);
      deform(cursor, dt, settings);
      cursor.pulseVelocity += (-170 * cursor.pulse - 2 * 0.42 * 13 * cursor.pulseVelocity) * dt;
      cursor.pulse = Math.max(-0.4, cursor.pulse + cursor.pulseVelocity * dt);
      dirty = true;
    }
    if (dirty) draw();
    raf = requestAnimationFrame(frame);
  };

  const start = () => {
    if (raf || !visible) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  };

  const onMove = (event: PointerEvent) => {
    const point = toWorld(event.clientX, event.clientY);
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.inside = point.inside;
  };
  const onLeave = (event: PointerEvent) => {
    if (!event.relatedTarget) pointer.inside = false;
  };
  const onLift = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') pointer.inside = false;
  };
  const onDown = (event: PointerEvent) => {
    const settings = getSettings();
    if (!settings.clickBurst || !settings.enableMouseInteraction || settings.paused || event.button !== 0) return;
    const point = toWorld(event.clientX, event.clientY);
    if (point.inside) burst(point.x, point.y);
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  const intersection = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    if (visible) start();
  });
  intersection.observe(container);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointerout', onLeave);
  window.addEventListener('pointerup', onLift);
  window.addEventListener('pointercancel', onLift);

  resize();
  start();

  return {
    refresh: () => {
      dirty = true;
    },
    dispose: () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerout', onLeave);
      window.removeEventListener('pointerup', onLift);
      window.removeEventListener('pointercancel', onLift);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
