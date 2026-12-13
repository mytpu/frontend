import type { ReactNode } from 'react';

import type { AsyncResult } from '@/shared/lib/useAsync';
import { Card, ErrorBlock, Skeleton } from '@/shared/ui/Card';

import type { WidgetCols, WidgetRows } from './boardStore';

import './widgets/widgets.css';

interface WidgetFrameProps<T> {
  title: string;
  cols: WidgetCols;
  rows: WidgetRows;
  result: AsyncResult<T>;
  emptyText: string;
  isEmpty?: (data: T) => boolean;
  children: (data: T) => ReactNode;
}

/** Рамка виджета: своё состояние загрузки, пустоты и ошибки у каждого сервиса.
    Упавший Moodle не превращает главную в экран ошибки — остальные виджеты живут. */
export function WidgetFrame<T>({ title, cols, rows, result, emptyText, isEmpty, children }: WidgetFrameProps<T>) {
  const { state, reload } = result;
  const lines = rows === 2 ? 6 : cols <= 2 ? 2 : 4;

  return (
    <Card title={title} className="widget">
      {state.status === 'loading' ? <Skeleton lines={lines} /> : null}

      {state.status === 'error' ? <ErrorBlock message={state.message} onRetry={reload} compact /> : null}

      {state.status === 'ready'
        ? isEmpty?.(state.data)
          ? <p className="widget__empty">{emptyText}</p>
          : children(state.data)
        : null}
    </Card>
  );
}
