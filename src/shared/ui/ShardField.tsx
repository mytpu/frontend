import { useEffect, useRef } from 'react';

import { readThemeColor } from '@/shared/theme/colors';

import { Shards } from './shards';
import type { Pointer } from './shards';

import './shard-field.css';

const MAX_DPR = 1.5;
const MAX_RELEASE_SPEED = 900;

/* С этих элементов перетаскивание не начинается: у них своё поведение. */
const SKIP =
  'a, button, input, textarea, select, label, [role="button"], dialog, .dialog, .palette, ' +
  '.map-scene, .board__cell, .board__tools, .board__resize, .skip-link';

/* Тянуть можно только с открытого места: под карточкой треугольника всё равно не видно,
   а выделение текста мышью должно оставаться рабочим. */
function isOpenSpace(target: Element): boolean {
  let current: Element | null = target;
  while (current && current !== document.body) {
    const style = getComputedStyle(current);
    if (style.backgroundImage !== 'none') return false;
    const background = style.backgroundColor;
    if (background !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(background)) return false;
    current = current.parentElement;
  }
  return true;
}

/** Фон-треугольники на всех экранах: плавают как в лава-лампе, расходятся от курсора, тащатся мышью. */
export function ShardField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pointer: Pointer = { x: -9999, y: -9999, inside: false };
    /* На узком экране частиц больше, но они мельче: фон остаётся текстурой, а не пятнами. */
    const narrow = window.innerWidth < 760;
    const shards = new Shards(narrow ? 12 : 14, narrow ? 0.72 : 1);
    shards.accent = readThemeColor('--accent', shards.accent);
    shards.ink = readThemeColor('--ink', shards.ink);

    let raf = 0;
    let last = 0;

    const draw = () => shards.draw(context);

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
      last = now;
      shards.step(dt, pointer);
      draw();
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (raf) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };

    const stop = () => {
      if (!raf) return;
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const width = window.innerWidth;
      const height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      /* Рисуем в CSS-пикселях: физику не нужно пересчитывать под плотность экрана. */
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      shards.resize(width, height);
      draw();
    };

    const onMove = (event: PointerEvent) => {
      /* Касание — это прокрутка страницы, а не наведение. */
      if (event.pointerType === 'touch') return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.inside = true;
    };

    const onLeave = (event: PointerEvent) => {
      if (!event.relatedTarget) pointer.inside = false;
    };

    const release = () => {
      const held = shards.grabbed;
      if (!held) return;
      const speed = Math.hypot(held.vx, held.vy);
      if (speed > MAX_RELEASE_SPEED) {
        held.vx *= MAX_RELEASE_SPEED / speed;
        held.vy *= MAX_RELEASE_SPEED / speed;
      }
      shards.grabbed = null;
      canvas.classList.remove('shard-field--drag');
      document.body.classList.remove('is-shard-dragging');
    };

    const onDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || event.button !== 0 || shards.grabbed) return;
      const target = event.target;
      if (!(target instanceof Element) || target.closest(SKIP) || !isOpenSpace(target)) return;

      const hit = shards.hit(event.clientX, event.clientY);
      if (!hit) return;

      shards.grabbed = hit;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.inside = true;
      canvas.classList.add('shard-field--drag');
      document.body.classList.add('is-shard-dragging');
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    const onTheme = () => {
      shards.accent = readThemeColor('--accent', shards.accent);
      shards.ink = readThemeColor('--ink', shards.ink);
      draw();
    };

    resize();
    const themeObserver = new MutationObserver(onTheme);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    window.addEventListener('resize', resize);

    if (reduce) {
      /* Без движения: статичный кадр, перерисовка только на смену темы и размера. */
      return () => {
        themeObserver.disconnect();
        window.removeEventListener('resize', resize);
      };
    }

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerout', onLeave);
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    start();

    return () => {
      stop();
      themeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerout', onLeave);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      document.body.classList.remove('is-shard-dragging');
    };
  }, []);

  return <canvas className="shard-field" ref={canvasRef} aria-hidden="true" />;
}
