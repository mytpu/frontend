import type { PointerEvent as ReactPointerEvent } from 'react';

import type { BoardApi, WidgetCols, WidgetId, WidgetRows } from './boardStore';
import { COLS } from './boardStore';

interface ResizeDeps {
  board: BoardApi;
  elementOf: (id: WidgetId) => HTMLElement | null;
  layout: (element: HTMLElement) => DOMRect;
  column: () => { width: number; gap: number };
  setGrid: (id: WidgetId, cols: WidgetCols, rows: WidgetRows) => void;
}

/** Ресайз за нижний уголок: карточка сразу перестраивается сеткой, соседи переезжают FLIP. */
export function useBoardResize({ board, elementOf, layout, column, setGrid }: ResizeDeps) {
  function startResize(event: ReactPointerEvent<HTMLButtonElement>, id: WidgetId) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const element = elementOf(id);
    const item = board.items.find((entry) => entry.id === id);
    const { width: columnWidth, gap } = column();
    if (!element || !item || columnWidth <= 0) return;

    event.currentTarget.setPointerCapture(event.pointerId);

    const rect = layout(element);
    const widthOf = (cols: WidgetCols) => cols * columnWidth + (cols - 1) * gap;
    let applied: { cols: WidgetCols; rows: WidgetRows } = { cols: item.cols, rows: item.rows };

    function onMove(moveEvent: PointerEvent) {
      const wanted = rect.width + (moveEvent.clientX - event.clientX);
      const cols = COLS.reduce(
        (best, option) => (Math.abs(widthOf(option) - wanted) < Math.abs(widthOf(best) - wanted) ? option : best),
        COLS[0],
      );
      const rows: WidgetRows = moveEvent.clientY - event.clientY > rect.height * 0.45 ? 2 : 1;
      if (cols !== applied.cols || rows !== applied.rows) {
        applied = { cols, rows };
        setGrid(id, cols, rows);
      }
    }

    function stop() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  return { startResize };
}
