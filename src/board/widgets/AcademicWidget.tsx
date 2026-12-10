import { Link } from 'react-router-dom';

import { academicDayLabel } from '@/api/academic';
import { useAcademic } from '@/api/useAcademic';
import { Card, Chip, ErrorBlock, Skeleton } from '@/shared/ui/Card';

import { rowsFor, type WidgetSize } from '../boardStore';
import './widgets.css';

export function AcademicWidget({ resource, size }: { resource: 'schedule' | 'grades'; size: WidgetSize }) {
  const { state, reload } = useAcademic(resource);
  const title = resource === 'schedule' ? 'Моё расписание' : 'Оценки';
  return <Card title={title} className={`widget widget--${size.toLowerCase()}`}
    badge={state.status === 'ready' && state.data.source === 'mock' ? <Chip tone="demo">Демо</Chip> : undefined}>
    {state.status === 'loading' ? <Skeleton lines={2} /> : null}
    {state.status === 'absent' ? <p className="widget__empty">Учебные данные не настроены на этом стенде.</p> : null}
    {state.status === 'error'
      ? <ErrorBlock message={state.message} onRetry={state.canRetry ? reload : undefined} compact />
      : null}
    {state.status === 'ready' ? <>
      {state.data.items.length === 0 ? <p className="widget__empty">Записей пока нет</p> : null}
      {state.data.resource === 'schedule' ? <ul className="rows">
        {state.data.items.slice(0, rowsFor(size)).map((row, index) =>
          <li className="row" key={`${row.dayOfWeek}-${row.start}-${index}`}>
            <span className="row__body">
              <span className="row__title">{row.subject}</span>
              <span className="row__meta">{academicDayLabel(row.dayOfWeek)} · {row.start}–{row.end}</span>
            </span>
          </li>,
        )}
      </ul> : null}
      {state.data.resource === 'grades' ? <ul className="rows">
        {state.data.items.slice(0, rowsFor(size)).map((row, index) =>
          <li className="row" key={`${row.subject}-${index}`}>
            <span className="row__title">{row.subject}</span>
            <span className="row__meta">{row.score} / {row.maxScore}</span>
          </li>,
        )}
      </ul> : null}
      <Link to={`/schedule?academic=${resource}`} className="btn btn--outline">Открыть раздел</Link>
    </> : null}
  </Card>;
}
