import { useState } from 'react';

import type { ChatCard, DocsCardData, DocsHit, RaspCardData, RaspItem } from '@/api/types';
import { CampusMapDialog } from '@/map/CampusMapDialog';
import { buildingIdOfNumber } from '@/map/buildings';
import { Icon } from '@/shared/ui/Icon';

import './cards.css';

/* Карточки инструментов шлюза. Данные приходят как `unknown`: форму проверяем здесь,
   а не доверяем ей — поток идёт из сети. */

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function asRasp(data: unknown): RaspCardData | null {
  const body = record(data);
  if (!body || !Array.isArray(body.items)) return null;

  const items: RaspItem[] = [];
  for (const entry of body.items) {
    const item = record(entry);
    if (!item) continue;
    const name = text(item.name);
    const url = text(item.url);
    if (!name || !url) continue;
    items.push({ name, kind: text(item.kind) ?? '', url, ...(text(item.hint) ? { hint: text(item.hint) as string } : {}) });
  }

  return { total: typeof body.total === 'number' ? body.total : items.length, items };
}

function asDocs(data: unknown): DocsCardData | null {
  const body = record(data);
  if (!body) return null;

  const hits: DocsHit[] = [];
  if (Array.isArray(body.hits)) {
    for (const entry of body.hits) {
      const hit = record(entry);
      if (!hit) continue;
      const title = text(hit.title);
      const url = text(hit.url);
      if (!title || !url) continue;
      hits.push({ title, url, excerpt: text(hit.excerpt) ?? '', ...(text(hit.section) ? { section: text(hit.section) as string } : {}) });
    }
  }

  return { found: body.found === true && hits.length > 0, hits };
}

/* «корп. 10, ауд. 403» из ответа шлюза — достаточная подсказка, чтобы открыть карту. */
function placeOf(item: RaspItem): { id: string; room: string } | null {
  const text = `${item.name} ${item.hint ?? ''}`;
  const building = /корп(?:ус)?\.?\s*(\d+[а-яa-z]?)/i.exec(text)?.[1];
  const id = building ? buildingIdOfNumber(building) : null;
  if (!id) return null;
  const room = /ауд(?:итория)?\.?\s*([а-яa-z0-9-]+)/i.exec(text)?.[1] ?? '';
  return { id, room };
}

export function ChatCardView({ card }: { card: ChatCard }) {
  if (card.tool === 'rasp_find') {
    const data = asRasp(card.data);
    if (data) return <RaspView data={data} summary={card.summary} hint={card.hint} />;
  }

  if (card.tool === 'docs_search') {
    const data = asDocs(card.data);
    if (data) return <DocsView data={data} summary={card.summary} hint={card.hint} />;
  }

  return <GenericView card={card} />;
}

function CardHead({ title, tool, count }: { title: string; tool: string; count?: number }) {
  return (
    <header className="card-tool__head">
      <span className="card-tool__name">{title}</span>
      {typeof count === 'number' ? <span className="card-tool__count">{count}</span> : null}
      <details className="card-tool__tool">
        <summary>инструмент</summary>
        <code>{tool}</code>
      </details>
    </header>
  );
}

function RaspView({ data, summary, hint }: { data: RaspCardData; summary: string; hint?: string }) {
  const [map, setMap] = useState<{ id: string; room: string } | null>(null);

  return (
    <section className="card-tool">
      <CardHead title="Расписание ТПУ" tool="rasp_find" count={data.total} />

      {data.items.length > 0 ? (
        <ul className="card-tool__list">
          {data.items.map((item) => {
            const place = placeOf(item);
            return (
              <li key={item.url} className="card-tool__row">
                <span className="card-tool__body">
                  <span className="card-tool__title">{item.name}</span>
                  <span className="card-tool__meta">
                    {item.kind}
                    {item.hint ? ` · ${item.hint}` : ''}
                  </span>
                </span>
                <span className="card-tool__actions">
                  {place ? (
                    <button className="card-tool__map" type="button" onClick={() => setMap(place)}>
                      На карте
                    </button>
                  ) : null}
                  <a className="card-tool__link" href={item.url} target="_blank" rel="noreferrer">
                    Расписание
                    <Icon name="external" size={14} />
                  </a>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="card-tool__meta">По запросу «{summary}» совпадений не найдено — уточните группу, аудиторию или фамилию преподавателя.</p>
      )}

      {hint && data.items.length > 0 ? <p className="card-tool__hint">{hint}</p> : null}

      <CampusMapDialog open={map !== null} onClose={() => setMap(null)} focus={map?.id ?? null} room={map?.room ?? ''} />
    </section>
  );
}

function DocsView({ data, summary, hint }: { data: DocsCardData; summary: string; hint?: string }) {
  return (
    <section className="card-tool">
      <CardHead title="Документы ТПУ" tool="docs_search" count={data.hits.length} />
      <p className="card-tool__summary">{summary}</p>

      {data.hits.length > 0 ? (
        <ul className="card-tool__list">
          {data.hits.map((hit) => (
            <li key={hit.url} className="card-tool__row card-tool__row--wide">
              <span className="card-tool__body">
                <a className="card-tool__title card-tool__title--link" href={hit.url} target="_blank" rel="noreferrer">
                  {hit.title}
                </a>
                {hit.section ? <span className="card-tool__meta">{hit.section}</span> : null}
                {hit.excerpt ? <span className="card-tool__excerpt">{hit.excerpt}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card-tool__meta">По документам ТПУ ничего не нашлось.</p>
      )}

      {hint ? <p className="card-tool__hint">{hint}</p> : null}
    </section>
  );
}

function GenericView({ card }: { card: ChatCard }) {
  return (
    <section className="card-tool">
      <CardHead title="Данные сервиса" tool={card.tool} />
      <p className="card-tool__summary">{card.summary}</p>
      {card.hint ? <p className="card-tool__hint">{card.hint}</p> : null}
      <details className="card-tool__raw">
        <summary>Данные инструмента</summary>
        <pre>{JSON.stringify(card.data, null, 2)}</pre>
      </details>
    </section>
  );
}
