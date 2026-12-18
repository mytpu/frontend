import { useRef } from 'react';
import { flushSync } from 'react-dom';

import type { BoardApi, WidgetCols, WidgetId, WidgetRows } from './boardStore';

/** Прямоугольник ячейки в разметке без transform/WAAPI-анимаций: по нему стабильно ловим курсор. */
function layoutRect(element: HTMLElement): DOMRect {
  const parent = element.offsetParent as HTMLElement | null;
  const parentRect = parent?.getBoundingClientRect();
  return new DOMRect(
    (parentRect?.left ?? 0) + element.offsetLeft,
    (parentRect?.top ?? 0) + element.offsetTop,
    element.offsetWidth,
    element.offsetHeight,
  );
}

/** Общая механика сетки: измерения до и после, FLIP-переезд соседей, морф размера и поиск ячейки под курсором. */
export function useGridMotion(board: BoardApi, grid: HTMLDivElement | null) {
  /** Наши WAAPI-анимации на ячейках: перед новым измерением их нужно отменить, иначе мерим середину полёта. */
  const running = useRef<WeakMap<HTMLElement, Animation>>(new WeakMap());

  function elementOf(id: WidgetId): HTMLElement | null {
    return grid?.querySelector<HTMLElement>(`[data-widget="${id}"]`) ?? null;
  }

  function elements(): Map<WidgetId, HTMLElement> {
    const found = new Map<WidgetId, HTMLElement>();
    for (const element of grid?.querySelectorAll<HTMLElement>('[data-widget]') ?? []) {
      found.set(element.dataset.widget as WidgetId, element);
    }
    return found;
  }

  function cancelMotion(element: HTMLElement): void {
    const animation = running.current.get(element);
    if (!animation) return;
    running.current.delete(element);
    animation.cancel();
  }

  function measure(): Map<WidgetId, DOMRect> {
    const rects = new Map<WidgetId, DOMRect>();
    const found = elements();
    for (const [id, element] of found) rects.set(id, layoutRect(element));
    return rects;
  }

  function animate(element: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions): void {
    cancelMotion(element);
    const animation = element.animate(frames, options);
    running.current.set(element, animation);
    animation.addEventListener('finish', () => {
      if (running.current.get(element) === animation) running.current.delete(element);
    }, { once: true });
  }

  function reduceMotion(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** Соседи переезжают из старых мест в новые; выбранную ячейку можно исключить (её ведёт перетаскивание). */
  function flipFrom(before: Map<WidgetId, DOMRect>, exclude?: WidgetId): void {
    if (reduceMotion()) return;
    for (const [id, element] of elements()) {
      if (id === exclude) continue;
      const first = before.get(id);
      if (!first) continue;
      /* Если сосед уже в полёте — стартуем с его видимого места, иначе с раскладки до перестановки. */
      const from = running.current.has(element) ? element.getBoundingClientRect() : first;
      const last = layoutRect(element);
      const dx = from.left - last.left;
      const dy = from.top - last.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      animate(
        element,
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
        { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' },
      );
    }
  }

  /** Ячейка, у которой изменился размер: плавно растём/сжимаемся от старого прямоугольника к новому. */
  function morph(id: WidgetId, first: DOMRect | undefined): void {
    if (reduceMotion() || !first) return;
    const element = elementOf(id);
    if (!element) return;
    const from = running.current.has(element) ? element.getBoundingClientRect() : first;
    const last = layoutRect(element);
    if (last.width <= 0 || last.height <= 0) return;
    const dx = from.left - last.left;
    const dy = from.top - last.top;
    const sx = from.width / last.width;
    const sy = from.height / last.height;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.005 && Math.abs(sy - 1) < 0.005) {
      return;
    }
    animate(
      element,
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, transformOrigin: 'top left' },
        { transform: 'translate(0, 0) scale(1, 1)', transformOrigin: 'top left' },
      ],
      { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' },
    );
  }

  function setGrid(id: WidgetId, cols: WidgetCols, rows: WidgetRows): void {
    const before = measure();
    flushSync(() => board.setGrid(id, cols, rows));
    flipFrom(before, id);
    morph(id, before.get(id));
  }

  /** Виджет под курсором: перетаскивание над ним сразу меняет порядок, как на домашнем экране телефона. */
  function under(px: number, py: number, exclude: WidgetId): WidgetId | null {
    let best: WidgetId | null = null;
    let distance = Infinity;
    for (const [id, element] of elements()) {
      if (id === exclude) continue;
      const rect = layoutRect(element);
      if (px < rect.left || px > rect.right || py < rect.top || py > rect.bottom) continue;
      const next = Math.hypot(px - (rect.left + rect.width / 2), py - (rect.top + rect.height / 2));
      if (next < distance) {
        distance = next;
        best = id;
      }
    }
    return best;
  }

  /** Ширина одной колонки сетки: по ней ресайз прилипает к 2/3/4/6. */
  function column(): { width: number; gap: number } {
    const element = grid;
    if (!element) return { width: 0, gap: 16 };
    const gap = Number.parseFloat(getComputedStyle(element).columnGap) || 16;
    const rect = element.getBoundingClientRect();
    return { width: (rect.width - gap * 5) / 6, gap };
  }

  /** Границы доски: перетаскиваемая карточка не должна выезжать за них. */
  function bounds(): DOMRect | null {
    return grid?.getBoundingClientRect() ?? null;
  }

  return { elementOf, layout: layoutRect, measure, flipFrom, setGrid, under, column, bounds, stopMotion: cancelMotion };
}
