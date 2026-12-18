import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { flushSync } from 'react-dom';

import type { BoardApi, WidgetId } from './boardStore';

const RETURN_MS = 240;
/** После перестановки не реагируем на соседа, пока курсор не сдвинулся: иначе виджет дёргается между ячейками. */
const REORDER_MARGIN = 12;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

interface DragState {
  id: WidgetId;
  element: HTMLElement;
  /** Положение ячейки в сетке без transform: от него считается смещение под курсором. */
  base: DOMRect;
  startX: number;
  startY: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
}

interface DragDeps {
  board: BoardApi;
  elementOf: (id: WidgetId) => HTMLElement | null;
  measure: () => Map<WidgetId, DOMRect>;
  layout: (element: HTMLElement) => DOMRect;
  bounds: () => DOMRect | null;
  stopMotion: (element: HTMLElement) => void;
  flipFrom: (before: Map<WidgetId, DOMRect>, exclude?: WidgetId) => void;
  under: (px: number, py: number, exclude: WidgetId) => WidgetId | null;
}

/** Захват карточки: pointer capture, подъём тенью и сглаженное движение строго внутри доски. */
export function useBoardDrag({ board, elementOf, layout, bounds, stopMotion, measure, flipFrom, under }: DragDeps) {
  const drag = useRef<DragState | null>(null);
  const over = useRef<WidgetId | null>(null);
  const frame = useRef(0);
  /** Токен последнего возврата: старый transitionend/таймер не должен сбрасывать новый захват. */
  const settleToken = useRef<symbol | null>(null);
  const [dragId, setDragId] = useState<WidgetId | null>(null);
  const [overId, setOverId] = useState<WidgetId | null>(null);

  function applyTransform(state: DragState) {
    state.element.style.transform = `translate3d(${state.x}px, ${state.y}px, 0)`;
  }

  /** Не даём карточке выехать за сетку: ни под меню, ни за край экрана. */
  function limitToBoard(state: DragState) {
    const boardRect = bounds();
    if (!boardRect) return;

    const limits = (min: number, max: number): [number, number] => {
      if (min > max) {
        const middle = (min + max) / 2;
        return [middle, middle];
      }
      return [min, max];
    };

    const [minX, maxX] = limits(boardRect.left - state.base.left, boardRect.right - state.base.right);
    const [minY, maxY] = limits(boardRect.top - state.base.top, boardRect.bottom - state.base.bottom);
    state.targetX = clamp(state.targetX, minX, maxX);
    state.targetY = clamp(state.targetY, minY, maxY);
    state.x = clamp(state.x, minX, maxX);
    state.y = clamp(state.y, minY, maxY);
  }

  function loop() {
    const state = drag.current;
    if (!state) return;

    state.x += (state.targetX - state.x) * 0.32;
    state.y += (state.targetY - state.y) * 0.32;
    limitToBoard(state);
    applyTransform(state);

    frame.current = requestAnimationFrame(loop);
  }

  /** Отпустили карточку — она плавно встаёт в свою ячейку. */
  function settleBack(element: HTMLElement) {
    const token = Symbol('settle');
    settleToken.current = token;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      element.style.transform = '';
      element.style.zIndex = '';
      element.style.willChange = '';
      return;
    }

    element.style.zIndex = '4';
    element.style.transition = `transform ${RETURN_MS}ms cubic-bezier(.2,.8,.2,1)`;
    element.style.transform = '';

    let timer = 0;
    const done = () => {
      window.clearTimeout(timer);
      element.removeEventListener('transitionend', done);
      if (settleToken.current !== token) return;
      settleToken.current = null;
      element.style.transition = '';
      element.style.zIndex = '';
      element.style.willChange = '';
    };
    element.addEventListener('transitionend', done);
    timer = window.setTimeout(done, RETURN_MS + 60);
  }

  function startDrag(event: ReactPointerEvent<HTMLElement>, id: WidgetId) {
    if (event.button !== 0) return;
    event.preventDefault();

    const element = elementOf(id);
    if (!element) return;

    /* Начинаем ровно с того места, где карточка видна сейчас: иначе быстрый повторный захват во
       время возврата или переезда соседей даёт рывок к ячейке. */
    const visual = element.getBoundingClientRect();
    settleToken.current = null;
    stopMotion(element);
    element.style.transition = '';
    element.style.zIndex = '';
    element.style.willChange = 'transform';
    const base = layout(element);
    const initialX = visual.left - base.left;
    const initialY = visual.top - base.top;

    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id,
      element,
      base,
      startX: event.clientX,
      startY: event.clientY,
      x: initialX,
      y: initialY,
      targetX: initialX,
      targetY: initialY,
    };
    limitToBoard(drag.current);
    applyTransform(drag.current);
    over.current = id;
    setDragId(id);
    setOverId(id);

    let lastReorderX = event.clientX;
    let lastReorderY = event.clientY;

    /** Как на домашнем экране телефона: над другой ячейкой порядок меняется сразу, соседи уезжают с FLIP. */
    function reorderOver(target: WidgetId, pointerX: number, pointerY: number) {
      const state = drag.current;
      if (!state) return;
      const before = measure();
      flushSync(() => board.reorder(state.id, target));

      /* Ячейка переехала в новом порядке — компенсируем это смещением под курсором. */
      const nextBase = layout(state.element);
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
      /* Компенсацию нужно применить в этом же кадре: иначе карточка на кадр прыгает в новую
         ячейку и только следующим rAF возвращается под курсор. */
      applyTransform(state);
      flipFrom(before, state.id);
      /* Курсор уже мог оказаться над другой ячейкой из-за перестроения. Запоминаем её, чтобы
         не запускать следующую перестановку, пока он действительно не перейдёт в новую. */
      over.current = under(pointerX, pointerY, state.id);
      setOverId(over.current);
    }

    function onMove(moveEvent: PointerEvent) {
      const state = drag.current;
      if (!state) return;

      state.targetX = moveEvent.clientX - state.startX;
      state.targetY = moveEvent.clientY - state.startY;

      const next = under(moveEvent.clientX, moveEvent.clientY, id);
      if (next && next !== over.current &&
          Math.hypot(moveEvent.clientX - lastReorderX, moveEvent.clientY - lastReorderY) > REORDER_MARGIN) {
        lastReorderX = moveEvent.clientX;
        lastReorderY = moveEvent.clientY;
        reorderOver(next, moveEvent.clientX, moveEvent.clientY);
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
