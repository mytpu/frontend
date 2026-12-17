import { useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';

import type { AcademicData } from '@/api/academic';
import { useAcademic } from '@/api/useAcademic';
import { Chip, ErrorBlock } from '@/shared/ui/Card';
import { Icon } from '@/shared/ui/Icon';
import type { IconName } from '@/shared/ui/Icon';
import { PageHeader } from '@/shared/ui/PageHeader';

import { convertGrade } from './gradeConversion';
import './study.css';

type StudyTab = 'grades' | 'absences';
type GradeRow = Extract<AcademicData, { resource: 'grades' }>['items'][number];
type AbsenceRow = Extract<AcademicData, { resource: 'absences' }>['items'][number];

const TABS: { id: StudyTab; label: string }[] = [
  { id: 'grades', label: 'Оценки' },
  { id: 'absences', label: 'Посещения' },
];

function percentOf(score: number, maxScore: number): number {
  return Math.max(0, Math.min(100, Math.round((score / maxScore) * 100)));
}

export function AcademicsPage() {
  const [params, setParams] = useSearchParams();
  const rawTab = params.get('tab') ?? params.get('academic');
  const tab: StudyTab = rawTab === 'absences' || rawTab === 'attendance' ? 'absences' : 'grades';
  const preview = params.get('demo') === '1';
  const { state, reload } = useAcademic(tab, 0, preview);
  const sourceIsMock = preview || (state.status === 'ready' && state.data.source === 'mock');

  function selectTab(next: StudyTab) {
    const values = new URLSearchParams(params);
    values.delete('academic');
    values.set('tab', next);
    setParams(values, { replace: true });
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') {
      return;
    }
    event.preventDefault();
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? TABS.length - 1
        : (index + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length;
    const next = TABS[nextIndex]!;
    selectTab(next.id);
    document.getElementById(`study-tab-${next.id}`)?.focus();
  }

  return (
    <>
      <PageHeader title="Учёба" />

      <section className="study">
        <div className="study__bar">
          <div className="study__tabs" role="tablist" aria-label="Учебные данные">
            {TABS.map((item, index) => (
              <button
                key={item.id}
                id={`study-tab-${item.id}`}
                className="study__tab"
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                tabIndex={tab === item.id ? 0 : -1}
                onClick={() => selectTab(item.id)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
              >
                {item.label}
              </button>
            ))}
          </div>
          {sourceIsMock ? <Chip tone="demo">{preview ? 'Макетные данные' : 'Демо-данные'}</Chip> : null}
        </div>

        {preview ? (
          <p className="study__note">
            Включён режим проверки дизайна. Без <code>?demo=1</code> экран показывает только ответ API.
          </p>
        ) : null}

        <div
          className="study__panel"
          role="tabpanel"
          id="study-panel"
          aria-labelledby={`study-tab-${tab}`}
          tabIndex={0}
        >
          {state.status === 'loading' ? <StudySkeleton /> : null}
          {state.status === 'absent' ? (
            <EmptyStudy
              icon="book"
              title="Раздел пока не подключён"
              text="Сервер вернул пустой ответ. Как только API начнёт отдавать данные, они появятся здесь."
            />
          ) : null}
          {state.status === 'error' ? (
            <ErrorBlock
              compact
              message={state.message}
              onRetry={state.canRetry ? reload : undefined}
            />
          ) : null}
          {state.status === 'ready' && state.data.items.length === 0 ? (
            <EmptyStudy
              icon={tab === 'grades' ? 'book' : 'calendar'}
              title={tab === 'grades' ? 'Оценок пока нет' : 'Пропусков пока нет'}
              text="API пока не вернул записи. Демо-значения сюда не подставляются — экран останется пустым до появления настоящих данных."
            />
          ) : null}
          {state.status === 'ready' && state.data.items.length > 0 && state.data.resource === 'grades' ? (
            <GradesView items={state.data.items as GradeRow[]} />
          ) : null}
          {state.status === 'ready' && state.data.items.length > 0 && state.data.resource === 'absences' ? (
            <AbsencesView items={state.data.items as AbsenceRow[]} />
          ) : null}
        </div>
      </section>
    </>
  );
}

function StudySkeleton() {
  return (
    <div className="study__loading" aria-live="polite">
      <span className="sr-only">Загружаем учебные данные…</span>
      <span className="study__summary-skeleton" />
      {Array.from({ length: 3 }, (_, index) => (
        <span key={index} className="study__row-skeleton" />
      ))}
    </div>
  );
}

function EmptyStudy({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <div className="study-empty">
      <span className="study-empty__icon" aria-hidden="true">
        <Icon name={icon} size={22} />
      </span>
      <div className="study-empty__copy">
        <p className="study-empty__title">{title}</p>
        <p className="study-empty__text">{text}</p>
      </div>
    </div>
  );
}

function GradesView({ items }: { items: GradeRow[] }) {
  const rows = items.map((item) => ({ ...item, percent: percentOf(item.score, item.maxScore) }));
  const [open, setOpen] = useState<number | null>(0);
  const average = Math.round(rows.reduce((sum, item) => sum + item.percent, 0) / rows.length);
  const best = rows.reduce((top, item) => (item.percent > top.percent ? item : top), rows[0]!);

  return (
    <>
      <div className="study-summary" aria-label="Сводка по оценкам">
        <div className="study-summary__item study-summary__item--lead">
          <span className="study-summary__label">Средний результат</span>
          <strong className="study-summary__value">{average}%</strong>
        </div>
        <div className="study-summary__item">
          <span className="study-summary__label">Предметов</span>
          <strong className="study-summary__value">{items.length}</strong>
        </div>
        <div className="study-summary__item">
          <span className="study-summary__label">Лучший результат</span>
          <strong className="study-summary__value">{best.percent}%</strong>
          <span className="study-summary__hint">{best.subject}</span>
        </div>
      </div>

      <div className="grade-list">
        {rows.map((row, index) => (
          <article className="grade-item" data-open={open === index || undefined} key={`${row.subject}-${index}`}>
            <h3 className="grade-item__heading">
              <button
                className="grade-item__toggle"
                type="button"
                aria-expanded={open === index}
                aria-controls={`grade-panel-${index}`}
                onClick={() => setOpen(open === index ? null : index)}
              >
                <span className="grade-item__chevron" aria-hidden="true">
                  <Icon name="down" size={16} />
                </span>
                <span className="grade-item__title">
                  <span className="grade-item__name">{row.subject}</span>
                  {row.kind ? <span className="grade-item__kind">{row.kind}</span> : null}
                </span>
                <span className="grade-item__marks">
                  {(() => {
                    const conversion = convertGrade(row.kind, row.percent);
                    return conversion ? (
                      <span
                        className="grade-item__conversion"
                        data-tone={conversion.tone}
                        title={row.kind ? `Тип дисциплины: ${row.kind}` : undefined}
                      >
                        {conversion.label}
                      </span>
                    ) : null;
                  })()}
                  <span className="grade-item__score">
                    {row.score} / {row.maxScore}
                  </span>
                </span>
              </button>
            </h3>

            {open === index ? (
              <div className="grade-item__body" id={`grade-panel-${index}`}>
                <div className="grade-table-wrap">
                  <table className="grade-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Контролирующее мероприятие</th>
                        <th>Балл</th>
                        <th>Макс. балл</th>
                        <th>Оценка</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>1</td>
                        <td>Итог по дисциплине</td>
                        <td>{row.score}</td>
                        <td>{row.maxScore}</td>
                        <td>{convertGrade(row.kind, row.percent)?.label ?? '—'}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="grade-item__note">
                  {row.percent}% от максимума
                  {row.kind ? ` · ${row.kind}` : ''}
                </p>
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </>
  );
}

function AbsencesView({ items }: { items: AbsenceRow[] }) {
  const missed = items.reduce((sum, item) => sum + item.absence, 0);
  const withoutMisses = items.filter((item) => item.absence === 0).length;
  const [open, setOpen] = useState<number | null>(0);

  return (
    <>
      <div className="study-summary" aria-label="Сводка по посещениям">
        <div className="study-summary__item study-summary__item--lead">
          <span className="study-summary__label">Пропущено</span>
          <strong className="study-summary__value">{missed}</strong>
        </div>
        <div className="study-summary__item">
          <span className="study-summary__label">Предметов</span>
          <strong className="study-summary__value">{items.length}</strong>
        </div>
        <div className="study-summary__item">
          <span className="study-summary__label">Без пропусков</span>
          <strong className="study-summary__value">{withoutMisses}</strong>
          <span className="study-summary__hint">из {items.length}</span>
        </div>
      </div>

      <div className="grade-list" aria-label="Посещения по предметам">
        {items.map((row, index) => {
          const percent = row.absenceAll > 0 ? percentOf(row.absence, row.absenceAll) : 0;
          const tone = percent > 20 ? 'low' : percent > 10 ? 'warn' : 'ok';
          return (
            <article className="grade-item" data-open={open === index || undefined} key={`${row.subject}-${index}`}>
              <h3 className="grade-item__heading">
                <button
                  className="grade-item__toggle"
                  type="button"
                  aria-expanded={open === index}
                  aria-controls={`absence-panel-${index}`}
                  onClick={() => setOpen(open === index ? null : index)}
                >
                  <span className="grade-item__chevron" aria-hidden="true">
                    <Icon name="down" size={16} />
                  </span>
                  <span className="grade-item__title">
                    <span className="grade-item__name">{row.subject}</span>
                    {row.kind ? <span className="grade-item__kind">{row.kind}</span> : null}
                  </span>
                  <span className="grade-item__marks">
                    <span className="grade-item__score">
                      {row.absence} из {row.absenceAll}
                    </span>
                  </span>
                </button>
              </h3>

              {open === index ? (
                <div className="grade-item__body" id={`absence-panel-${index}`}>
                  <div className="absence-detail">
                    <div
                      className="study-card__bar"
                      role="progressbar"
                      aria-label={`${row.subject}: пропущено ${row.absence} из ${row.absenceAll}`}
                      aria-valuenow={percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <span className="study-card__fill" data-tone={tone} style={{ width: `${percent}%` }} />
                    </div>
                    <div className="study-card__foot">
                      <span>пропущено</span>
                      <span>{percent}% занятий</span>
                    </div>
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </>
  );
}
