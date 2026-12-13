import { useEffect, useState } from 'react';

import { api } from '@/api/client';
import type { Deadline } from '@/api/types';
import { useAsync } from '@/shared/lib/useAsync';
import { Chip } from '@/shared/ui/Card';

import { WidgetFrame } from '../WidgetFrame';
import { rowsFor } from '../boardStore';
import type { WidgetCols, WidgetRows } from '../boardStore';

import './deadlines.css';

const KEY = 'mytpu.deadlines.v1';

/* Отметки «выполнено» живут локально: API Moodle для этого ещё нет. */
function readDone(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : [];
  } catch {
    return [];
  }
}

export function DeadlinesWidget({ cols, rows }: { cols: WidgetCols; rows: WidgetRows }) {
  const result = useAsync(api.deadlines);
  const limit = rowsFor(cols, rows);
  const [done, setDone] = useState<string[]>(readDone);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(done));
    } catch {
      /* приватный режим — отметки просто не сохранятся */
    }
  }, [done]);

  function toggle(id: string) {
    setDone((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]));
  }

  return (
    <WidgetFrame
      title="Дедлайны"
      cols={cols}
      rows={rows}
      result={result}
      emptyText="Дедлайнов нет — все задания закрыты"
      isEmpty={(data: Deadline[]) => data.length === 0}
    >
      {(items) => (
        <ul className="rows">
          {items.slice(0, limit).map((item) => {
            const checked = done.includes(item.id);

            return (
              <li key={item.id} className="deadline" data-tone={item.tone} data-done={checked || undefined}>
                <label className="deadline__check">
                  <input type="checkbox" checked={checked} onChange={() => toggle(item.id)} />
                  <span className="sr-only">Выполнено: {item.title}</span>
                </label>
                <span className="row__body">
                  <span className="row__title">{item.title}</span>
                  <span className="row__meta">
                    {item.subject} · {item.source}
                  </span>
                </span>
                <span className="row__side">
                  <Chip tone={item.tone === 'warn' ? 'warn' : 'neutral'}>{item.due}</Chip>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </WidgetFrame>
  );
}
