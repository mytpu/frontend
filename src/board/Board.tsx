import { useState, type PointerEvent as ReactPointerEvent } from 'react';

import { Icon } from '@/shared/ui/Icon';

import type { BoardApi, BoardItem, WidgetId } from './boardStore';
import { widgetMeta } from './boardStore';
import { BoardSettings } from './BoardSettings';
import { AcademicWidget } from './widgets/AcademicWidget';
import { DeadlinesWidget } from './widgets/DeadlinesWidget';
import { InboxWidget } from './widgets/InboxWidget';
import { RequestsWidget } from './widgets/RequestsWidget';
import { useBoardDrag } from './useBoardDrag';
import { useBoardResize } from './useBoardResize';
import { useGridMotion } from './useGridMotion';

import './Board.css';

const PRESETS = [
  { size: 'S', cols: 2, rows: 1, title: 'Четверть ширины' },
  { size: 'M', cols: 3, rows: 1, title: 'Половина ширины' },
  { size: 'L', cols: 6, rows: 2, title: 'Вся ширина и два ряда' },
] as const;

function widgetFor(item: BoardItem) {
  switch (item.id) {
    case 'today':
      return <AcademicWidget resource="schedule" cols={item.cols} rows={item.rows} />;
    case 'deadlines':
      return <DeadlinesWidget cols={item.cols} rows={item.rows} />;
    case 'inbox':
      return <InboxWidget cols={item.cols} rows={item.rows} />;
    case 'marks':
      return <AcademicWidget resource="grades" cols={item.cols} rows={item.rows} />;
    case 'requests':
      return <RequestsWidget cols={item.cols} rows={item.rows} />;
    default:
      return null;
  }
}

/** Доска: захват за ручку с 3D-подъёмом, перестановка с FLIP, ресайз за уголок и оборот настроек. */
export function Board({ board }: { board: BoardApi }) {
  const [grid, setGrid] = useState<HTMLDivElement | null>(null);
  const motion = useGridMotion(board, grid);
  const drag = useBoardDrag({
    board,
    elementOf: motion.elementOf,
    measure: motion.measure,
    flipFrom: motion.flipFrom,
    under: motion.under,
  });
  const resize = useBoardResize({
    board,
    elementOf: motion.elementOf,
    column: motion.column,
    setGrid: motion.setGrid,
  });
  const [flipped, setFlipped] = useState<WidgetId | null>(null);

  /** Тянем карточку за любое место, кроме кнопок, ссылок и полей. На узком экране и на касании — только ручка. */
  function startCardDrag(event: ReactPointerEvent<HTMLDivElement>, id: WidgetId) {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    if (window.matchMedia('(max-width: 720px)').matches) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, label, [role="button"], [contenteditable="true"]')) return;
    drag.startDrag(event, id);
  }

  return (
    <div className="board" ref={setGrid}>
      {board.items
        .filter((item) => item.visible)
        .map((item) => {
          const meta = widgetMeta(item.id);
          const dragging = drag.dragId === item.id;
          const target = drag.dragId !== null && drag.overId === item.id && drag.dragId !== item.id;
          const open = flipped === item.id;

          return (
            <div
              key={item.id}
              data-widget={item.id}
              data-flipped={open || undefined}
              className={[
                'board__cell',
                `board__cell--c${item.cols}`,
                `board__cell--r${item.rows}`,
                dragging ? 'board__cell--dragging' : '',
                target ? 'board__cell--over' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <div className="board__flip">
                <div
                  className="board__face board__face--front"
                  inert={open}
                  onPointerDown={(event) => startCardDrag(event, item.id)}
                >
                  <div className="board__tools">
                    <button
                      className="board__handle board__handle--grip"
                      type="button"
                      aria-label={`Переместить «${meta.title}»`}
                      onPointerDown={(event) => drag.startDrag(event, item.id)}
                    >
                      <Icon name="grip" size={16} />
                    </button>

                    <span className="board__sizes" role="group" aria-label={`Размер «${meta.title}»`}>
                      {PRESETS.map((preset) => (
                        <button
                          key={preset.size}
                          className="board__size"
                          type="button"
                          title={preset.title}
                          aria-pressed={item.cols === preset.cols && item.rows === preset.rows}
                          onClick={() => motion.setGrid(item.id, preset.cols, preset.rows)}
                        >
                          {preset.size}
                        </button>
                      ))}
                    </span>

                    <button
                      className="board__handle"
                      type="button"
                      aria-label={`Настройки «${meta.title}»`}
                      onClick={() => setFlipped(item.id)}
                    >
                      <Icon name="settings" size={16} />
                    </button>
                  </div>

                  {widgetFor(item)}

                  <button
                    className="board__resize"
                    type="button"
                    aria-label={`Изменить размер «${meta.title}»`}
                    onPointerDown={(event) => resize.startResize(event, item.id)}
                  />
                </div>

                <BoardSettings
                  item={item}
                  meta={meta}
                  open={open}
                  onGrid={motion.setGrid}
                  onHide={() => {
                    setFlipped(null);
                    board.toggle(item.id);
                  }}
                  onClose={() => setFlipped(null)}
                />
              </div>

              {resize.resize?.id === item.id ? (
                <span
                  className="board__ghost"
                  style={{ width: resize.resize.width, height: resize.resize.height }}
                  aria-hidden="true"
                />
              ) : null}
            </div>
          );
        })}
    </div>
  );
}
