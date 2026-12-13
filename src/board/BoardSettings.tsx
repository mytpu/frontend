import { Icon } from '@/shared/ui/Icon';

import type { BoardItem, WidgetCols, WidgetMeta, WidgetRows } from './boardStore';
import { COLS } from './boardStore';

import './board-settings.css';

interface BoardSettingsProps {
  item: BoardItem;
  meta: WidgetMeta;
  open: boolean;
  onGrid: (id: BoardItem['id'], cols: WidgetCols, rows: WidgetRows) => void;
  onHide: () => void;
  onClose: () => void;
}

/** Оборот карточки: ширина, высота и скрытие — только для этого виджета. */
export function BoardSettings({ item, meta, open, onGrid, onHide, onClose }: BoardSettingsProps) {
  return (
    <div className="board__face board__face--back" inert={!open}>
      <header className="board__back-head">
        <h3 className="board__back-title">{meta.title}</h3>
        <button className="board__handle" type="button" aria-label="Свернуть настройки" onClick={onClose}>
          <Icon name="close" size={16} />
        </button>
      </header>

      <span className="board__back-label board__back-label--width">Ширина</span>
      <div className="board__back-row board__back-row--width" role="group" aria-label="Ширина виджета">
        {COLS.map((cols) => (
          <button
            key={cols}
            className="board__back-choice"
            type="button"
            aria-pressed={item.cols === cols}
            onClick={() => onGrid(item.id, cols, item.rows)}
          >
            {cols}
          </button>
        ))}
      </div>

      <span className="board__back-label">Высота</span>
      <div className="board__back-row" role="group" aria-label="Высота виджета">
        {([1, 2] as WidgetRows[]).map((rows) => (
          <button
            key={rows}
            className="board__back-choice"
            type="button"
            aria-pressed={item.rows === rows}
            onClick={() => onGrid(item.id, item.cols, rows)}
          >
            {rows === 1 ? 'один ряд' : 'два ряда'}
          </button>
        ))}
      </div>

      <div className="board__back-foot">
        <button className="board__back-hide" type="button" onClick={onHide}>
          Скрыть с доски
        </button>
        <button className="board__back-done" type="button" onClick={onClose}>
          Готово
        </button>
      </div>
    </div>
  );
}
