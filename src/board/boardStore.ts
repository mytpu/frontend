import { useCallback, useEffect, useMemo, useState } from 'react';

import type { ServiceId } from '@/api/types';

/* Доска студента: какие виджеты видны, в каком порядке и какого размера.
   Набор хранится в localStorage, поэтому настройка переживает перезагрузку,
   а битое или устаревшее значение не ломает главную — оно замещается умолчанием. */

export type WidgetId = 'today' | 'deadlines' | 'inbox' | 'marks' | 'requests';

/** Ширина в колонках шестиколоночной сетки и высота в рядах. */
export type WidgetCols = 2 | 3 | 4 | 6;
export type WidgetRows = 1 | 2;

/** Старый формат размера: нужен только для чтения сохранённых настроек. */
type LegacySize = 'S' | 'M' | 'L';

export interface WidgetMeta {
  id: WidgetId;
  title: string;
  service: ServiceId;
  serviceLabel: string;
  cols: WidgetCols;
  rows: WidgetRows;
}

export interface BoardItem {
  id: WidgetId;
  visible: boolean;
  cols: WidgetCols;
  rows: WidgetRows;
}

export interface BoardApi {
  items: BoardItem[];
  isCustom: boolean;
  toggle: (id: WidgetId) => void;
  setGrid: (id: WidgetId, cols: WidgetCols, rows: WidgetRows) => void;
  move: (id: WidgetId, direction: -1 | 1) => void;
  reorder: (from: WidgetId, to: WidgetId) => void;
  reset: () => void;
}

export const COLS: WidgetCols[] = [2, 3, 4, 6];

export const WIDGETS: WidgetMeta[] = [
  { id: 'today', title: 'Сегодня', service: 'rasp', serviceLabel: 'Расписание', cols: 6, rows: 2 },
  { id: 'deadlines', title: 'Дедлайны', service: 'moodle', serviceLabel: 'Moodle', cols: 3, rows: 1 },
  { id: 'inbox', title: 'Почта и курсы', service: 'mail', serviceLabel: 'Почта', cols: 3, rows: 1 },
  { id: 'marks', title: 'Оценки', service: 'lk', serviceLabel: 'Личный кабинет', cols: 3, rows: 1 },
  { id: 'requests', title: 'Заявки', service: 'help', serviceLabel: 'help.tpu.ru', cols: 3, rows: 1 },
];

const STORAGE_KEY = 'mytpu.board.v1';

const DEFAULT_ITEMS: BoardItem[] = WIDGETS.map(({ id, cols, rows }) => ({ id, visible: true, cols, rows }));

const known = (value: string): value is WidgetId => WIDGETS.some((widget) => widget.id === value);

function isCols(value: unknown): value is WidgetCols {
  return typeof value === 'number' && (COLS as number[]).includes(value);
}

function isRows(value: unknown): value is WidgetRows {
  return value === 1 || value === 2;
}

function fromLegacy(size: unknown, fallback: WidgetMeta): Pick<BoardItem, 'cols' | 'rows'> {
  if (size === 'S') return { cols: 2, rows: 1 };
  if (size === 'M') return { cols: 3, rows: 1 };
  if (size === 'L') return { cols: 6, rows: 2 };
  return { cols: fallback.cols, rows: fallback.rows };
}

/** Чтение настройки: неизвестные виджеты выбрасываем, пропущенные — добавляем из умолчаний. */
function read(): BoardItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_ITEMS;

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_ITEMS;

    const items: BoardItem[] = [];
    for (const entry of parsed) {
      if (typeof entry !== 'object' || entry === null) continue;
      const record = entry as Record<string, unknown>;
      const id = record.id;
      if (typeof id !== 'string' || !known(id) || items.some((item) => item.id === id)) continue;

      const meta = WIDGETS.find((widget) => widget.id === id) ?? WIDGETS[0];
      const legacy = fromLegacy(record.size as LegacySize, meta);
      items.push({
        id,
        visible: record.visible !== false,
        cols: isCols(record.cols) ? record.cols : legacy.cols,
        rows: isRows(record.rows) ? record.rows : legacy.rows,
      });
    }

    for (const fallback of DEFAULT_ITEMS) {
      if (!items.some((item) => item.id === fallback.id)) items.push(fallback);
    }

    return items.length > 0 ? items : DEFAULT_ITEMS;
  } catch {
    return DEFAULT_ITEMS;
  }
}

function write(items: BoardItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* приватный режим или переполненное хранилище — настройка просто не сохранится */
  }
}

export function useBoard(): BoardApi {
  const [items, setItems] = useState<BoardItem[]>(read);

  useEffect(() => {
    write(items);
  }, [items]);

  const toggle = useCallback((id: WidgetId) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, visible: !item.visible } : item)));
  }, []);

  const setGrid = useCallback((id: WidgetId, cols: WidgetCols, rows: WidgetRows) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, cols, rows } : item)));
  }, []);

  const move = useCallback((id: WidgetId, direction: -1 | 1) => {
    setItems((current) => {
      const index = current.findIndex((item) => item.id === id);
      const target = index + direction;
      if (index === -1 || target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }, []);

  const reorder = useCallback((from: WidgetId, to: WidgetId) => {
    setItems((current) => {
      const source = current.findIndex((item) => item.id === from);
      const target = current.findIndex((item) => item.id === to);
      if (source === -1 || target === -1 || source === target) return current;
      const next = [...current];
      const [moved] = next.splice(source, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    setItems(DEFAULT_ITEMS);
  }, []);

  const isCustom = useMemo(
    () =>
      items.some((item, index) => {
        const fallback = DEFAULT_ITEMS[index];
        return (
          item.id !== fallback.id ||
          item.cols !== fallback.cols ||
          item.rows !== fallback.rows ||
          item.visible !== fallback.visible
        );
      }),
    [items],
  );

  return { items, isCustom, toggle, setGrid, move, reorder, reset };
}

export function widgetMeta(id: WidgetId): WidgetMeta {
  return WIDGETS.find((widget) => widget.id === id) ?? WIDGETS[0];
}

/** Сколько строк списка показывать: узкий виджет — короткая выжимка, высокий — до шести. */
export function rowsFor(cols: WidgetCols, rows: WidgetRows): number {
  if (rows === 2) return 6;
  return cols <= 2 ? 2 : 3;
}
