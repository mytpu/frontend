import { flushSync } from 'react-dom';

import type { BoardApi, WidgetCols, WidgetId, WidgetRows } from './boardStore';

/** Общая механика сетки: измерения до и после, FLIP-переезд соседей и поиск ближайшей ячейки. */
export function useGridMotion(board: BoardApi, grid: HTMLDivElement | null) {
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

  function measure(): Map<WidgetId, DOMRect> {
    const rects = new Map<WidgetId, DOMRect>();
    for (const [id, element] of elements()) rects.set(id, element.getBoundingClientRect());
    return rects;
  }

  function flipFrom(before: Map<WidgetId, DOMRect>) {
    for (const [id, element] of elements()) {
      const first = before.get(id);
      if (!first) continue;
      const last = element.getBoundingClientRect();
      const dx = first.left - last.left;
      const dy = first.top - last.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      element.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], {
        duration: 280,
        easing: 'cubic-bezier(.2,.8,.2,1)',
      });
    }
  }

  function setGrid(id: WidgetId, cols: WidgetCols, rows: WidgetRows) {
    const before = measure();
    flushSync(() => board.setGrid(id, cols, rows));
    flipFrom(before);
  }

  function nearest(px: number, py: number, exclude: WidgetId): WidgetId | null {
    let best: WidgetId | null = null;
    let distance = Infinity;
    for (const [id, element] of elements()) {
      if (id === exclude) continue;
      const rect = element.getBoundingClientRect();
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

  return { elementOf, measure, flipFrom, setGrid, nearest, column };
}
