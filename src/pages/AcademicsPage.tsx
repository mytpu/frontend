import { useEffect, useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';

import {
  AcademicError,
  loadAcademic,
  loadDisciplines,
  loadStudies,
  type AcademicData,
  type DisciplineRow,
  type StudyRow,
} from '@/api/academic';
import { ErrorBlock } from '@/shared/ui/Card';
import { Icon } from '@/shared/ui/Icon';
import type { IconName } from '@/shared/ui/Icon';
import { PageHeader } from '@/shared/ui/PageHeader';

import { DisciplineAbsencesView, DisciplinesView } from './DisciplinesView';
import { convertGrade, shortKind } from './gradeConversion';
import './study.css';

type StudyTab = 'grades' | 'absences';
type GradeRow = Extract<AcademicData, { resource: 'grades' }>['items'][number];
type AbsenceRow = Extract<AcademicData, { resource: 'absences' }>['items'][number];
type StudiesState = { status: 'loading' } | { status: 'ready'; items: StudyRow[] };

const TABS: { id: StudyTab; label: string }[] = [
  { id: 'grades', label: 'Оценки' },
  { id: 'absences', label: 'Посещения' },
];

function percentOf(score: number, maxScore: number): number {
  return Math.max(0, Math.min(100, Math.round((score / maxScore) * 100)));
}

function parseStudyParam(value: string | null): number | undefined {
  if (!value || !/^[1-9][0-9]{0,14}$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}

function pickStudy(items: StudyRow[], requested: number | undefined): number | undefined {
  if (requested !== undefined && items.some((item) => item.studyId === requested)) return requested;
  return items.find((item) => item.current)?.studyId ?? items[0]?.studyId;
}

export function AcademicsPage() {
  const [params, setParams] = useSearchParams();
  const rawTab = params.get('tab') ?? params.get('academic');
  const tab: StudyTab = rawTab === 'absences' || rawTab === 'attendance' ? 'absences' : 'grades';
  const [dataState, setDataState] = useState<
    | { status: 'loading' }
    | { status: 'disciplines'; items: DisciplineRow[]; studyId?: number }
    | { status: 'legacy'; grades: GradeRow[]; absences: AbsenceRow[] }
    | { status: 'absent' }
    | { status: 'error'; message: string; canRetry: boolean }
  >({ status: 'loading' });
  const [studiesState, setStudiesState] = useState<StudiesState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const requestedStudy = parseStudyParam(params.get('study'));
  const studies = studiesState.status === 'ready' ? studiesState.items : [];
  const selectedStudyId = pickStudy(studies, requestedStudy);
  const studiesReady = studiesState.status === 'ready';
  const viewState = dataState.status === 'disciplines' && dataState.studyId !== selectedStudyId
    ? { status: 'loading' as const }
    : dataState;

  useEffect(() => {
    const ctrl = new AbortController();
    loadStudies(ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) setStudiesState({ status: 'ready', items: data?.items ?? [] });
      })
      .catch(() => {
        // Список групп вспомогательный: старый бэкенд или сбой не должен закрывать «Учёбу».
        if (!ctrl.signal.aborted) setStudiesState({ status: 'ready', items: [] });
      });
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    if (!studiesReady) return;
    const ctrl = new AbortController();
    loadDisciplines(ctrl.signal, selectedStudyId)
      .then(async (data) => {
        if (ctrl.signal.aborted) return;
        if (data) {
          setDataState({ status: 'disciplines', items: data.items, studyId: selectedStudyId });
          return;
        }
        const [legacyGrades, legacyAbsences] = await Promise.all([
          loadAcademic('grades', ctrl.signal),
          loadAcademic('absences', ctrl.signal),
        ]);
        if (ctrl.signal.aborted) return;
        if (!legacyGrades && !legacyAbsences) {
          setDataState({ status: 'absent' });
          return;
        }
        setDataState({
          status: 'legacy',
          grades: legacyGrades?.resource === 'grades' ? legacyGrades.items : [],
          absences: legacyAbsences?.resource === 'absences' ? legacyAbsences.items : [],
        });
      })
      .catch((error: unknown) => {
        if (ctrl.signal.aborted) return;
        if (error instanceof AcademicError && error.status === 401) {
          setDataState({ status: 'error', message: 'Сервис не принял сессию. Войдите снова.', canRetry: false });
          return;
        }
        setDataState({ status: 'error', message: 'Не удалось загрузить учебные данные.', canRetry: true });
      });
    return () => ctrl.abort();
  }, [attempt, selectedStudyId, studiesReady]);

  function selectTab(next: StudyTab) {
    const values = new URLSearchParams(params);
    values.delete('academic');
    values.set('tab', next);
    setParams(values, { replace: true });
  }

  function selectStudy(next: number) {
    const values = new URLSearchParams(params);
    values.set('study', String(next));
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
        {studies.length > 1 ? (
          <div className="study__groups" role="group" aria-label="Группа">
            {studies.map((study) => (
              <button
                key={study.studyId}
                className="study__group"
                type="button"
                aria-pressed={study.studyId === selectedStudyId}
                onClick={() => selectStudy(study.studyId)}
              >
                <span>{study.groupTitle}</span>
                <span className="study__group-semester">{study.semester} семестр</span>
              </button>
            ))}
          </div>
        ) : null}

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
        </div>

        <div
          className="study__panel"
          role="tabpanel"
          id="study-panel"
          aria-labelledby={`study-tab-${tab}`}
          tabIndex={0}
        >
          {viewState.status === 'loading' ? <StudySkeleton /> : null}
          {viewState.status === 'absent' ? (
            <EmptyStudy
              icon={tab === 'grades' ? 'book' : 'calendar'}
              title="Раздел пока не подключён"
              text="Сервер вернул пустой ответ. Как только API начнёт отдавать данные, они появятся здесь."
            />
          ) : null}
          {viewState.status === 'error' ? (
            <ErrorBlock
              compact
              message={viewState.message}
              onRetry={viewState.canRetry ? () => {
                setDataState({ status: 'loading' });
                setAttempt((n) => n + 1);
              } : undefined}
            />
          ) : null}
          {viewState.status === 'disciplines' && viewState.items.length === 0 ? (
            <EmptyStudy
              icon={tab === 'grades' ? 'book' : 'calendar'}
              title={tab === 'grades' ? 'Оценок пока нет' : 'Пропусков пока нет'}
              text="API пока не вернул дисциплины. Как только они появятся, экран заполнится автоматически."
            />
          ) : null}
          {viewState.status === 'disciplines' && viewState.items.length > 0 && tab === 'grades' ? (
            <DisciplinesView key={selectedStudyId ?? 0} items={viewState.items} studyId={selectedStudyId} />
          ) : null}
          {viewState.status === 'disciplines' && viewState.items.length > 0 && tab === 'absences' ? (
            <DisciplineAbsencesView
              key={selectedStudyId ?? 0}
              items={viewState.items}
              studyId={selectedStudyId}
            />
          ) : null}
          {viewState.status === 'legacy' && tab === 'grades' && viewState.grades.length === 0 ? (
            <EmptyStudy
              icon="book"
              title="Оценок пока нет"
              text="API пока не вернул записи. Как только они появятся, экран заполнится автоматически."
            />
          ) : null}
          {viewState.status === 'legacy' && tab === 'grades' && viewState.grades.length > 0 ? (
            <GradesView items={viewState.grades} />
          ) : null}
          {viewState.status === 'legacy' && tab === 'absences' && viewState.absences.length === 0 ? (
            <EmptyStudy
              icon="calendar"
              title="Пропусков пока нет"
              text="API пока не вернул записи. Как только они появятся, экран заполнится автоматически."
            />
          ) : null}
          {viewState.status === 'legacy' && tab === 'absences' && viewState.absences.length > 0 ? (
            <AbsencesView items={viewState.absences} />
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
  const rows = items.map((item) => {
    const score = typeof item.score === 'number' ? item.score : null;
    const maxScore = typeof item.maxScore === 'number' && item.maxScore > 0 ? item.maxScore : null;
    return {
      ...item,
      score,
      maxScore,
      percent: score !== null && maxScore !== null ? percentOf(score, maxScore) : null,
    };
  });
  const [open, setOpen] = useState<number | null>(null);
  const scored = rows.filter((row) => row.percent !== null);
  const average = scored.length > 0
    ? Math.round(scored.reduce((sum, row) => sum + (row.percent ?? 0), 0) / scored.length)
    : null;
  const best = scored.length > 0
    ? scored.reduce((top, row) => ((row.percent ?? 0) > (top.percent ?? 0) ? row : top), scored[0]!)
    : null;

  return (
    <>
      {average !== null && best ? (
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
            <strong className="study-summary__value">{best.percent ?? 0}%</strong>
            <span className="study-summary__hint">{best.subject}</span>
          </div>
        </div>
      ) : (
        <p className="study__note">Баллы появятся, когда API их вернёт; пока показаны дисциплины и вид контроля.</p>
      )}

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
                  {row.kind ? <span className="grade-item__kind">{shortKind(row.kind)}</span> : null}
                </span>
                <span className="grade-item__marks">
                  {(() => {
                    const conversion = row.percent !== null ? convertGrade(row.kind, row.percent) : null;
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
                  {row.percent !== null ? (
                    <span className="grade-item__score">
                      {row.score} / {row.maxScore}
                    </span>
                  ) : null}
                </span>
              </button>
            </h3>

            <div className="grade-item__drawer" aria-hidden={open !== index}>
              <div className="grade-item__drawer-inner">
                <div className="grade-item__body" id={`grade-panel-${index}`}>
                  {row.percent !== null ? (
                    <>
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
                        {row.kind ? ` · ${shortKind(row.kind)}` : ''}
                      </p>
                    </>
                  ) : (
                    <p className="grade-item__note">Баллы по дисциплине API пока не передал.</p>
                  )}
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function AbsencesView({ items }: { items: AbsenceRow[] }) {
  const missed = items.reduce((sum, item) => sum + item.absence, 0);
  const total = items.reduce((sum, item) => sum + item.absenceAll, 0);
  const [open, setOpen] = useState<number | null>(null);

  return (
    <>
      <div className="study-summary" aria-label="Сводка по посещениям">
        <div className="study-summary__item study-summary__item--lead">
          <strong className="study-summary__value">{missed}/{total}</strong>
          <span className="study-summary__hint">часов пропущено</span>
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
                    {row.kind ? <span className="grade-item__kind">{shortKind(row.kind)}</span> : null}
                  </span>
                  <span className="grade-item__marks">
                    <span className="grade-item__score">{row.absence}/{row.absenceAll}</span>
                  </span>
                </button>
              </h3>

              <div className="grade-item__drawer" aria-hidden={open !== index}>
                <div className="grade-item__drawer-inner">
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
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
