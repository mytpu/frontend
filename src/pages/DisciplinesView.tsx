import { useEffect, useRef, useState } from 'react';

import {
  AcademicError,
  loadDisciplineDetail,
  type AssessmentSummary,
  type DisciplineDetail,
  type DisciplineRow,
} from '@/api/academic';
import { ErrorBlock } from '@/shared/ui/Card';
import { Icon } from '@/shared/ui/Icon';

import { convertGrade, shortKind } from './gradeConversion';

type RetryState =
  | { status: 'loading' }
  | { status: 'ready'; item: DisciplineDetail }
  | { status: 'error'; message: string; canRetry: boolean };

function formatScore(value: number | undefined): string {
  if (value === undefined) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

function isEmptySummary(summary: AssessmentSummary | undefined): boolean {
  if (!summary) return true;
  return (summary.score ?? 0) === 0 && (summary.maxScore ?? 0) === 0 && (summary.minScore ?? 0) === 0;
}

function percentOf(value: number, total: number): number {
  return Math.max(0, Math.min(100, Math.round((value / total) * 100)));
}

function keyOf(row: DisciplineRow): string {
  return `${row.disciplineId}:${row.assessmentTypeId}`;
}

function useDetailRetry(studyId?: number) {
  const [overrides, setOverrides] = useState<Record<string, RetryState>>({});
  const controllers = useRef<Map<string, AbortController>>(new Map());

  useEffect(() => {
    const active = controllers.current;
    return () => {
      active.forEach((ctrl) => ctrl.abort());
      active.clear();
    };
  }, []);

  function retry(row: DisciplineRow) {
    const key = keyOf(row);
    controllers.current.get(key)?.abort();
    const ctrl = new AbortController();
    controllers.current.set(key, ctrl);
    setOverrides((prev) => ({ ...prev, [key]: { status: 'loading' } }));

    loadDisciplineDetail(row.disciplineId, row.assessmentTypeId, ctrl.signal, studyId)
      .then((res) => {
        if (ctrl.signal.aborted) return;
        setOverrides((prev) => ({ ...prev, [key]: { status: 'ready', item: res.item } }));
      })
      .catch((error: unknown) => {
        if (ctrl.signal.aborted) return;
        if (error instanceof AcademicError && error.status === 401) {
          setOverrides((prev) => ({
            ...prev,
            [key]: { status: 'error', message: 'Сервис не принял сессию. Войдите снова.', canRetry: false },
          }));
          return;
        }
        setOverrides((prev) => ({
          ...prev,
          [key]: { status: 'error', message: 'Не удалось загрузить детали дисциплины.', canRetry: true },
        }));
      });
  }

  function resolve(row: DisciplineRow): { detail?: DisciplineDetail; state?: RetryState } {
    const state = overrides[keyOf(row)];
    if (state?.status === 'ready') return { detail: state.item, state };
    if (state) return { state };
    return { detail: row.detail };
  }

  return { resolve, retry };
}

/** Вкладка «Оценки»: без пропусков (они живут во вкладке «Посещения»). */
export function DisciplinesView({ items, studyId }: { items: DisciplineRow[]; studyId?: number }) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const { resolve, retry } = useDetailRetry(studyId);

  const totalCredits = items.reduce((sum, item) => sum + item.credits, 0);
  const percents: { subject: string; percent: number }[] = [];
  for (const row of items) {
    const { detail } = resolve(row);
    const fin = detail?.finalAssessment;
    const score = row.score ?? fin?.score;
    const max = row.score !== undefined ? 100 : fin?.maxScore;
    if (score !== undefined && max !== undefined && max > 0) {
      percents.push({ subject: row.name, percent: percentOf(score, max) });
    }
  }
  const average = percents.length > 0
    ? Math.round(percents.reduce((sum, p) => sum + p.percent, 0) / percents.length)
    : null;
  const best = percents.length > 0
    ? percents.reduce((top, p) => (p.percent > top.percent ? p : top), percents[0]!)
    : null;

  return (
    <>
      <div className="study-summary" aria-label="Сводка по оценкам">
        {average !== null ? (
          <div className="study-summary__item study-summary__item--lead">
            <span className="study-summary__label">Средний результат</span>
            <strong className="study-summary__value">{average}%</strong>
          </div>
        ) : null}
        <div className={`study-summary__item${average === null ? ' study-summary__item--lead' : ''}`}>
          <span className="study-summary__label">Предметов</span>
          <strong className="study-summary__value">{items.length}</strong>
        </div>
        {totalCredits > 0 ? (
          <div className="study-summary__item">
            <span className="study-summary__label">Зачётных ед.</span>
            <strong className="study-summary__value">{totalCredits}</strong>
          </div>
        ) : null}
        {best ? (
          <div className="study-summary__item">
            <span className="study-summary__label">Лучший результат</span>
            <strong className="study-summary__value">{best.percent}%</strong>
            <span className="study-summary__hint">{best.subject}</span>
          </div>
        ) : null}
      </div>

      <div className="grade-list">
        {items.map((row) => {
          const key = keyOf(row);
          const isOpen = openKey === key;
          const { detail, state } = resolve(row);
          const fin = detail?.finalAssessment;
          const displayScore = row.score ?? fin?.score;
          const displayMax = row.score !== undefined ? 100 : fin?.maxScore;
          const conversion = displayScore !== undefined && displayMax && displayMax > 0
            ? convertGrade(row.kind, percentOf(displayScore, displayMax))
            : null;

          return (
            <article className="grade-item" data-open={isOpen || undefined} key={key}>
              <h3 className="grade-item__heading">
                <button
                  className="grade-item__toggle"
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`discipline-panel-${key}`}
                  onClick={() => setOpenKey(isOpen ? null : key)}
                >
                  <span className="grade-item__chevron" aria-hidden="true">
                    <Icon name="down" size={16} />
                  </span>
                  <span className="grade-item__title">
                    <span className="grade-item__name">{row.name}</span>
                    {row.kind ? <span className="grade-item__kind">{shortKind(row.kind)}</span> : null}
                    {row.credits > 0 ? <span className="grade-item__meta">{row.credits} з.е.</span> : null}
                  </span>
                  <span className="grade-item__marks">
                    {row.gradeTitle ? (
                      <span className="grade-item__conversion" data-tone={conversion?.tone ?? 'ok'}>
                        {row.gradeTitle}
                      </span>
                    ) : conversion && displayScore !== undefined && displayScore > 0 ? (
                      <span className="grade-item__conversion" data-tone={conversion.tone}>
                        {conversion.label}
                      </span>
                    ) : null}
                    {displayScore !== undefined ? (
                      <span className="grade-item__score">
                        {formatScore(displayScore)}{displayMax ? ` / ${formatScore(displayMax)}` : ''}
                      </span>
                    ) : null}
                  </span>
                </button>
              </h3>

              <div className="grade-item__drawer" aria-hidden={!isOpen}>
                <div className="grade-item__drawer-inner">
                  <div className="grade-item__body" id={`discipline-panel-${key}`}>
                    {state?.status === 'loading' ? (
                      <div className="discipline-skeleton" aria-live="polite">
                        <span className="sr-only">Загружаем баллы…</span>
                        <span className="study__summary-skeleton" />
                        <span className="study__row-skeleton" />
                      </div>
                    ) : state?.status === 'error' ? (
                      <ErrorBlock
                        compact
                        message={state.message}
                        onRetry={state.canRetry ? () => retry(row) : undefined}
                      />
                    ) : detail ? (
                      <DisciplineDetailBody detail={detail} row={row} />
                    ) : (
                      <ErrorBlock
                        compact
                        message="Детали дисциплины не загрузились."
                        onRetry={() => retry(row)}
                      />
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}

function DisciplineDetailBody({ detail, row }: { detail: DisciplineDetail; row: DisciplineRow }) {
  const summaries: { label: string; data: AssessmentSummary }[] = [];
  if (!isEmptySummary(detail.continuousAssessment) && detail.continuousAssessment) {
    summaries.push({ label: 'Текущая', data: detail.continuousAssessment });
  }
  if (!isEmptySummary(detail.midtermAssessment) && detail.midtermAssessment) {
    summaries.push({ label: 'Рубежная', data: detail.midtermAssessment });
  }
  if (!isEmptySummary(detail.finalAssessment) && detail.finalAssessment) {
    summaries.push({ label: 'Итоговая', data: detail.finalAssessment });
  }

  return (
    <div className="discipline-detail">
      {summaries.length > 0 ? (
        <div className="discipline-stats">
          {summaries.map(({ label, data }) => (
            <div className="discipline-stat" key={label}>
              <span className="discipline-stat__label">{label}</span>
              <strong className="discipline-stat__value">
                {formatScore(data.score)} / {formatScore(data.maxScore)}
              </strong>
              {data.minScore !== undefined && data.minScore > 0 ? (
                <span className="discipline-stat__hint">мин. {formatScore(data.minScore)}</span>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {detail.gradedActivities.length > 0 ? (
        <div className="grade-table-wrap">
          <table className="grade-table">
            <thead>
              <tr>
                <th>Мероприятие</th>
                <th>Срок</th>
                <th>Балл</th>
                <th>Оценено</th>
              </tr>
            </thead>
            <tbody>
              {detail.gradedActivities.map((activity, idx) => {
                const label = [activity.type, activity.number].filter((v) => v !== undefined).join(' ');
                const title = [label, activity.name].filter(Boolean).join(' · ') || 'Мероприятие';
                return (
                  <tr key={`${title}-${idx}`}>
                    <td>
                      {title}
                      {activity.required ? <span className="discipline-required" title="Обязательное"> *</span> : null}
                    </td>
                    <td>{activity.dueDate ?? '—'}</td>
                    <td>
                      {activity.score !== undefined
                        ? `${formatScore(activity.score)} / ${formatScore(activity.maxScore)}`
                        : `— / ${formatScore(activity.maxScore)}`}
                    </td>
                    <td>{activity.assessmentDate ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="grade-item__note">Текущих мероприятий пока нет.</p>
      )}

      <p className="grade-item__note">
        Всего {row.totalHours} ч (аудиторных {row.classroomHours} ч)
        {row.assessmentDate ? ` · итог ${row.assessmentDate}` : ''}
      </p>
    </div>
  );
}

/** Вкладка «Посещения»: использует missedContactHours из get-discipline-detail и classroomHours/kind из get-disciplines. */
export function DisciplineAbsencesView({ items, studyId }: { items: DisciplineRow[]; studyId?: number }) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const { resolve, retry } = useDetailRetry(studyId);

  const missed = items.reduce((sum, row) => sum + (resolve(row).detail?.missedContactHours ?? 0), 0);
  const total = items.reduce((sum, row) => sum + row.classroomHours, 0);

  return (
    <>
      <div className="study-summary" aria-label="Сводка по посещениям">
        <div className="study-summary__item study-summary__item--lead">
          <strong className="study-summary__value">{total > 0 ? `${missed}/${total}` : missed}</strong>
          <span className="study-summary__hint">часов пропущено</span>
        </div>
      </div>

      <div className="grade-list" aria-label="Посещения по предметам">
        {items.map((row) => {
          const key = keyOf(row);
          const isOpen = openKey === key;
          const { detail, state } = resolve(row);
          const missedHours = detail?.missedContactHours;
          const totalHours = row.classroomHours;
          const percent = missedHours !== undefined && totalHours > 0 ? percentOf(missedHours, totalHours) : 0;
          const tone = percent > 20 ? 'low' : percent > 10 ? 'warn' : 'ok';

          return (
            <article className="grade-item" data-open={isOpen || undefined} key={key}>
              <h3 className="grade-item__heading">
                <button
                  className="grade-item__toggle"
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`absence-panel-${key}`}
                  onClick={() => setOpenKey(isOpen ? null : key)}
                >
                  <span className="grade-item__chevron" aria-hidden="true">
                    <Icon name="down" size={16} />
                  </span>
                  <span className="grade-item__title">
                    <span className="grade-item__name">{row.name}</span>
                    {row.kind ? <span className="grade-item__kind">{shortKind(row.kind)}</span> : null}
                  </span>
                  <span className="grade-item__marks">
                    <span className="grade-item__score">
                      {missedHours === undefined
                        ? '—'
                        : totalHours > 0 ? `${missedHours}/${totalHours}` : `${missedHours} ч`}
                    </span>
                  </span>
                </button>
              </h3>

              <div className="grade-item__drawer" aria-hidden={!isOpen}>
                <div className="grade-item__drawer-inner">
                  <div className="grade-item__body" id={`absence-panel-${key}`}>
                    {state?.status === 'loading' ? (
                      <span className="study__row-skeleton" />
                    ) : state?.status === 'error' ? (
                      <ErrorBlock
                        compact
                        message={state.message}
                        onRetry={state.canRetry ? () => retry(row) : undefined}
                      />
                    ) : missedHours === undefined ? (
                      <ErrorBlock
                        compact
                        message="Данные по пропускам не загрузились."
                        onRetry={() => retry(row)}
                      />
                    ) : (
                      <div className="absence-detail">
                        {totalHours > 0 ? (
                          <>
                            <div
                              className="study-card__bar"
                              role="progressbar"
                              aria-label={`${row.name}: пропущено ${missedHours} из ${totalHours}`}
                              aria-valuenow={percent}
                              aria-valuemin={0}
                              aria-valuemax={100}
                            >
                              <span className="study-card__fill" data-tone={tone} style={{ width: `${percent}%` }} />
                            </div>
                            <div className="study-card__foot">
                              <span>пропущено контактных часов</span>
                              <span>{percent}% занятий</span>
                            </div>
                          </>
                        ) : (
                          <p className="grade-item__note">Пропущено контактных часов: {missedHours}.</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
