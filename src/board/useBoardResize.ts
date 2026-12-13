import { useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

import type { BoardApi, WidgetCols, WidgetId, WidgetRows } from './boardStore';
import { COLS } from './boardStore';

export interface ResizeState {
  id: WidgetId;
  cols: WidgetCols;
  rows: WidgetRows;
  width: number;
  height: number;
}

interface ResizeDeps {
  board: BoardApi;
  elementOf: (id: WidgetId) => HTMLElement | null;
  column: () => { width: number; gap: number };
  setGrid: (id: WidgetId, cols: WidgetCols, rows: WidgetRows) => void;
}

/** Ресайз за нижний уголок: призрачный контур прилипает к колонкам 2/3/4/6 и к одному-двум рядам. */
export function useBoardResize({ board, elementOf, column, setGrid }: ResizeDeps) {
  const [resize, setResize] = useState<ResizeState | null>(null);

  function startResize(event: ReactPointerEvent<HTMLButtonElement>, id: WidgetId) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const element = elementOf(id);
    const item = board.items.find((entry) => entry.id === id);
    const { width: columnWidth, gap } = column();
    if (!element || !item || columnWidth <= 0) return;

    event.currentTarget.setPointerCapture(event.pointerId);

    const rect = element.getBoundingClientRect();
    const widthOf = (cols: WidgetCols) => cols * columnWidth + (cols - 1) * gap;
    const origin = { cols: item.cols, rows: item.rows };
    let next: ResizeState = { id, cols: item.cols, rows: item.rows, width: widthOf(item.cols), height: rect.height };
    setResize(next);

    function onMove(moveEvent: PointerEvent) {
      const wanted = rect.width + (moveEvent.clientX - event.clientX);
      const cols = COLS.reduce(
        (best, option) => (Math.abs(widthOf(option) - wanted) < Math.abs(widthOf(best) - wanted) ? option : best),
        COLS[0],
      );
      const rows: WidgetRows = moveEvent.clientY - event.clientY > rect.height * 0.45 ? 2 : 1;
      next = {
        id,
        cols,
        rows,
        width: widthOf(cols),
        height: rows === 2 ? rect.height * 2 + gap : rect.height,
      };
      setResize(next);
    }

    function stop() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      setResize(null);
      if (next.cols !== origin.cols || next.rows !== origin.rows) setGrid(id, next.cols, next.rows);
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  return { resize, startResize };
}
