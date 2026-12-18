import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { flushSync } from 'react-dom';

import type { BoardApi, WidgetId } from './boardStore';

const TILT = 5;
const RETURN_MS = 240;
/** После перестановки не реагируем на соседа, пока курсор не сдвинулся: иначе виджет дёргается между ячейками. */
const REORDER_MARGIN = 8;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

interface DragState {
  id: WidgetId;
  element: HTMLElement;
  /** Положение ячейки в сетке без transform: от него считается смещение под курсором. */
  base: DOMRect;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  x: number;
  y: number;
  tiltX: number;
  tiltY: number;
  targetX: number;
  targetY: number;
  targetTiltX: number;
  targetTiltY: number;
}

interface DragDeps {
  board: BoardApi;
  elementOf: (id: WidgetId) => HTMLElement | null;
  measure: () => Map<WidgetId, DOMRect>;
  flipFrom: (before: Map<WidgetId, DOMRect>, exclude?: WidgetId) => void;
  under: (px: number, py: number, exclude: WidgetId) => WidgetId | null;
}

/** Захват карточки: pointer capture, подъём на 28 px и наклон от скорости, сглаженный в rAF. */
export function useBoardDrag({ board, elementOf, measure, flipFrom, under }: DragDeps) {
  const drag = useRef<DragState | null>(null);
  const over = useRef<WidgetId | null>(null);
  const frame = useRef(0);
  const [dragId, setDragId] = useState<WidgetId | null>(null);
  const [overId, setOverId] = useState<WidgetId | null>(null);

  function loop() {
    const state = drag.current;
    if (!state) return;

    state.x += (state.targetX - state.x) * 0.32;
    state.y += (state.targetY - state.y) * 0.32;
    state.tiltX += (state.targetTiltX - state.tiltX) * 0.18;
    state.tiltY += (state.targetTiltY - state.tiltY) * 0.18;

    state.element.style.transform =
      `translate3d(${state.x}px, ${state.y}px, 28px) scale(1.02) ` +
      `rotateX(${state.tiltX}deg) rotateY(${state.tiltY}deg)`;

    frame.current = requestAnimationFrame(loop);
  }

  /** Отпустили карточку — она плавно встаёт в свою ячейку. */
  function settleBack(element: HTMLElement) {
    element.style.willChange = '';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      element.style.transform = '';
      element.style.zIndex = '';
      return;
    }

    element.style.zIndex = '4';
    element.style.transition = `transform ${RETURN_MS}ms cubic-bezier(.2,.8,.2,1)`;
    element.style.transform = '';

    const done = () => {
      element.style.transition = '';
      element.style.zIndex = '';
      element.removeEventListener('transitionend', done);
    };
    element.addEventListener('transitionend', done);
    window.setTimeout(done, RETURN_MS + 60);
  }

  function startDrag(event: ReactPointerEvent<HTMLElement>, id: WidgetId) {
    if (event.button !== 0) return;
    event.preventDefault();

    const element = elementOf(id);
    if (!element) return;

    /* Возобновление после незавершённого возврата: сначала встаём в свою ячейку, потом меряем. */
    element.style.transition = '';
    element.style.transform = '';
    element.style.zIndex = '';
    const base = element.getBoundingClientRect();

    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id,
      element,
      base,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      x: 0,
      y: 0,
      tiltX: 0,
      tiltY: 0,
      targetX: 0,
      targetY: 0,
      targetTiltX: 0,
      targetTiltY: 0,
    };
    over.current = id;
    setDragId(id);
    setOverId(id);

    let lastReorderX = event.clientX;
    let lastReorderY = event.clientY;

    /** Как на домашнем экране телефона: над другой ячейкой порядок меняется сразу, соседи уезжают с FLIP. */
    function reorderOver(target: WidgetId) {
      const state = drag.current;
      if (!state) return;
      const before = measure();
      flushSync(() => board.reorder(state.id, target));

      /* Ячейка переехала в новом порядке — компенсируем это смещением под курсором. */
      const previousTransform = state.element.style.transform;
      state.element.style.transform = 'none';
      const nextBase = state.element.getBoundingClientRect();
      state.element.style.transform = previousTransform;
      const dx = nextBase.left - state.base.left;
      const dy = nextBase.top - state.base.top;
      if (dx !== 0 || dy !== 0) {
        state.base = nextBase;
        state.x -= dx;
        state.y -= dy;
        state.targetX -= dx;
        state.targetY -= dy;
        state.startX += dx;
        state.startY += dy;
      }
      flipFrom(before, state.id);
      over.current = state.id;
      setOverId(state.id);
    }

    function onMove(moveEvent: PointerEvent) {
      const state = drag.current;
      if (!state) return;

      state.targetX = moveEvent.clientX - state.startX;
      state.targetY = moveEvent.clientY - state.startY;

      const dx = moveEvent.clientX - state.lastX;
      const dy = moveEvent.clientY - state.lastY;
      state.lastX = moveEvent.clientX;
      state.lastY = moveEvent.clientY;
      state.targetTiltX = clamp(-dy * 0.35, -TILT, TILT);
      state.targetTiltY = clamp(dx * 0.35, -TILT, TILT);

      const next = under(moveEvent.clientX, moveEvent.clientY, id);
      if (next && next !== over.current &&
          Math.hypot(moveEvent.clientX - lastReorderX, moveEvent.clientY - lastReorderY) > REORDER_MARGIN) {
        lastReorderX = moveEvent.clientX;
        lastReorderY = moveEvent.clientY;
        reorderOver(next);
      }
    }

    function stop() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      cancelAnimationFrame(frame.current);

      const state = drag.current;
      drag.current = null;
      over.current = null;
      setDragId(null);
      setOverId(null);

      if (state) settleBack(state.element);
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    frame.current = requestAnimationFrame(loop);
  }

  return { dragId, overId, startDrag };
}
