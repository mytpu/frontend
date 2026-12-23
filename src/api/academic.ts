export const ACADEMIC_ENDPOINT = '/api/ai/academic';

export type AcademicResource = 'schedule' | 'attendance' | 'grades' | 'absences';

export interface DisciplineRow {
  disciplineId: number;
  name: string;
  assessmentTypeId: number;
  kind?: string;
  totalHours: number;
  classroomHours: number;
  credits: number;
  score?: number;
  gradeTitle?: string;
  literaTitle?: string;
  assessmentDate?: string;
  detail?: DisciplineDetail;
}

export interface StudyRow {
  studyId: number;
  groupTitle: string;
  semester: number;
  current: boolean;
}

export interface AssessmentSummary {
  score?: number;
  maxScore?: number;
  minScore?: number;
}

export interface GradedActivity {
  type?: string;
  number?: number;
  name?: string;
  required: boolean;
  dueDate?: string;
  minScore?: number;
  maxScore?: number;
  score?: number;
  assessmentDate?: string;
}

export interface DisciplineDetail {
  continuousAssessment?: AssessmentSummary;
  midtermAssessment?: AssessmentSummary;
  finalAssessment?: AssessmentSummary;
  missedContactHours?: number;
  gradedActivities: GradedActivity[];
}

export const academicWeekdays = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;
const dayLabels = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
const clockTime = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;

export function academicDayLabel(weekday: string): string | undefined {
  return dayLabels[academicWeekdays.findIndex((value) => value === weekday)];
}

interface AcademicRecords {
  schedule: {
    dayOfWeek: string;
    start: string;
    end: string;
    subject: string;
    room: string;
    building?: string;
    kind?: string;
    teacher?: string;
  }[];
  attendance: { date: string; subject: string; status: string }[];
  absences: { subject: string; absence: number; absenceAll: number; kind?: string }[];
  grades: { subject: string; score?: number; maxScore?: number; kind?: string }[];
}

export type AcademicData = {
  [Resource in AcademicResource]: { resource: Resource; source: 'mock' | 'tpu'; items: AcademicRecords[Resource] }
}[AcademicResource];

export async function loadAcademic(
  resource: AcademicResource,
  signal: AbortSignal,
  date?: string,
): Promise<AcademicData | null> {
  const query = resource === 'schedule' && date ? `?date=${encodeURIComponent(date)}` : '';
  const response = await fetch(`${ACADEMIC_ENDPOINT}/${resource}${query}`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  });
  if (response.status === 404 || (response.ok && response.headers.get('Content-Type')?.startsWith('text/html'))) {
    return null;
  }
  if (!response.ok) throw new AcademicError(response.status);
  const data = await response.json() as { source?: string; items?: unknown } | null;
  if ((data?.source !== 'mock' && data?.source !== 'tpu') || !Array.isArray(data.items) ||
      !data.items.every((item: unknown) => validItem(resource, item))) {
    throw new AcademicError(503);
  }
  return { resource, source: data.source, items: data.items } as AcademicData;
}

function validItem(resource: AcademicResource, item: unknown): boolean {
  if (typeof item !== 'object' || item === null) return false;
  const row = item as Record<string, unknown>;
  if (typeof row.subject !== 'string' || !row.subject.trim()) return false;
  switch (resource) {
    case 'schedule': {
      const keys = Object.keys(row);
      const allowed = new Set(['dayOfWeek', 'start', 'end', 'subject', 'room', 'building', 'kind', 'teacher']);
      return keys.length >= 5 && keys.every((key) => allowed.has(key)) &&
        academicWeekdays.some((day) => day === row.dayOfWeek) &&
        typeof row.start === 'string' && clockTime.test(row.start) && typeof row.end === 'string' &&
        clockTime.test(row.end) && row.start < row.end && typeof row.room === 'string' &&
        (row.building === undefined || typeof row.building === 'string') &&
        (row.kind === undefined || typeof row.kind === 'string') &&
        (row.teacher === undefined || typeof row.teacher === 'string');
    }
    case 'attendance': {
      if (Object.keys(row).length !== 3 || typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
        return false;
      }
      const date = new Date(row.date);
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === row.date &&
        (row.status === 'present' || row.status === 'absent');
    }
    case 'grades': {
      const allowed = new Set(['subject', 'score', 'maxScore', 'kind']);
      const hasScore = row.score !== undefined;
      const hasMaxScore = row.maxScore !== undefined;
      const validScores = !hasScore && !hasMaxScore || (
        typeof row.score === 'number' && typeof row.maxScore === 'number' &&
        Number.isInteger(row.score) && Number.isInteger(row.maxScore) &&
        row.score >= 0 && row.maxScore > 0 && row.maxScore <= 2147483647 && row.score <= row.maxScore
      );
      return Object.keys(row).every((key) => allowed.has(key)) &&
        validScores &&
        (row.kind === undefined || typeof row.kind === 'string');
    }
    case 'absences':
      return Object.keys(row).every((key) => ['subject', 'absence', 'absenceAll', 'kind'].includes(key)) &&
        typeof row.absence === 'number' && Number.isInteger(row.absence) &&
        typeof row.absenceAll === 'number' && Number.isInteger(row.absenceAll) &&
        row.absence >= 0 && row.absenceAll >= 0 && row.absenceAll <= 2147483647 &&
        (row.kind === undefined || typeof row.kind === 'string');
  }
}

export async function loadDisciplines(
  signal: AbortSignal,
  studyId?: number,
): Promise<{ source: 'mock' | 'tpu'; items: DisciplineRow[] } | null> {
  const query = studyId === undefined ? '' : `?studyId=${encodeURIComponent(String(studyId))}`;
  const response = await fetch(`${ACADEMIC_ENDPOINT}/disciplines${query}`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  });
  if (response.status === 404 || (response.ok && response.headers.get('Content-Type')?.startsWith('text/html'))) {
    return null;
  }
  if (!response.ok) throw new AcademicError(response.status);
  const data = await response.json() as { source?: string; items?: unknown } | null;
  if ((data?.source !== 'mock' && data?.source !== 'tpu') || !Array.isArray(data.items) ||
      !data.items.every((item: unknown) => validDiscipline(item))) {
    throw new AcademicError(503);
  }
  return { source: data.source, items: data.items };
}

export async function loadDisciplineDetail(
  disciplineId: number,
  assessmentTypeId: number,
  signal: AbortSignal,
  studyId?: number,
): Promise<{ source: 'mock' | 'tpu'; item: DisciplineDetail }> {
  const query = new URLSearchParams({
    disciplineId: String(disciplineId),
    assessmentTypeId: String(assessmentTypeId),
  });
  if (studyId !== undefined) query.set('studyId', String(studyId));
  const response = await fetch(`${ACADEMIC_ENDPOINT}/discipline?${query.toString()}`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  });
  if (!response.ok) throw new AcademicError(response.status);
  const data = await response.json() as { source?: string; item?: unknown } | null;
  if ((data?.source !== 'mock' && data?.source !== 'tpu') || !validDetail(data.item)) {
    throw new AcademicError(503);
  }
  return { source: data.source, item: data.item };
}

/** Записи обучения пользователя (группы). Старый бэкенд без /studies → null, как у дисциплин. */
export async function loadStudies(
  signal: AbortSignal,
): Promise<{ source: 'mock' | 'tpu'; items: StudyRow[] } | null> {
  const response = await fetch(`${ACADEMIC_ENDPOINT}/studies`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  });
  if (response.status === 404 || (response.ok && response.headers.get('Content-Type')?.startsWith('text/html'))) {
    return null;
  }
  if (!response.ok) throw new AcademicError(response.status);
  const data = await response.json() as { source?: string; items?: unknown } | null;
  if ((data?.source !== 'mock' && data?.source !== 'tpu') || !Array.isArray(data.items) ||
      !data.items.every((item: unknown) => validStudy(item))) {
    throw new AcademicError(503);
  }
  const items = data.items as StudyRow[];
  if (items.length > 0 && (items.filter((item) => item.current).length !== 1 ||
      new Set(items.map((item) => item.studyId)).size !== items.length)) {
    throw new AcademicError(503);
  }
  return { source: data.source, items };
}

function validStudy(item: unknown): item is StudyRow {
  if (typeof item !== 'object' || item === null) return false;
  const row = item as Record<string, unknown>;
  return typeof row.studyId === 'number' && Number.isSafeInteger(row.studyId) && row.studyId > 0 &&
    typeof row.groupTitle === 'string' && row.groupTitle.trim().length > 0 &&
    typeof row.semester === 'number' && Number.isSafeInteger(row.semester) && row.semester > 0 &&
    typeof row.current === 'boolean';
}

function isFiniteNonNeg(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isOptionalFiniteNonNeg(value: unknown): boolean {
  return value === undefined || isFiniteNonNeg(value);
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function validDiscipline(item: unknown): item is DisciplineRow {
  if (typeof item !== 'object' || item === null) return false;
  const row = item as Record<string, unknown>;
  return typeof row.disciplineId === 'number' && Number.isInteger(row.disciplineId) && row.disciplineId > 0 &&
    typeof row.assessmentTypeId === 'number' && Number.isInteger(row.assessmentTypeId) && row.assessmentTypeId > 0 &&
    typeof row.name === 'string' && row.name.trim().length > 0 &&
    typeof row.totalHours === 'number' && Number.isInteger(row.totalHours) && row.totalHours >= 0 &&
    typeof row.classroomHours === 'number' && Number.isInteger(row.classroomHours) && row.classroomHours >= 0 &&
    typeof row.credits === 'number' && Number.isInteger(row.credits) && row.credits >= 0 &&
    isOptionalString(row.kind) &&
    isOptionalFiniteNonNeg(row.score) &&
    isOptionalString(row.gradeTitle) &&
    isOptionalString(row.literaTitle) &&
    isOptionalString(row.assessmentDate) &&
    (row.detail === undefined || validDetail(row.detail));
}

function validSummary(value: unknown): boolean {
  if (value === undefined) return true;
  if (typeof value !== 'object' || value === null) return false;
  const obj = value as Record<string, unknown>;
  return isOptionalFiniteNonNeg(obj.score) &&
    isOptionalFiniteNonNeg(obj.maxScore) &&
    isOptionalFiniteNonNeg(obj.minScore);
}

function validActivity(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const obj = value as Record<string, unknown>;
  return isOptionalString(obj.type) &&
    (obj.number === undefined || (typeof obj.number === 'number' && Number.isInteger(obj.number) && obj.number >= 0)) &&
    isOptionalString(obj.name) &&
    typeof obj.required === 'boolean' &&
    isOptionalString(obj.dueDate) &&
    isOptionalFiniteNonNeg(obj.minScore) &&
    isOptionalFiniteNonNeg(obj.maxScore) &&
    isOptionalFiniteNonNeg(obj.score) &&
    isOptionalString(obj.assessmentDate);
}

function validDetail(value: unknown): value is DisciplineDetail {
  if (typeof value !== 'object' || value === null) return false;
  const obj = value as Record<string, unknown>;
  return validSummary(obj.continuousAssessment) &&
    validSummary(obj.midtermAssessment) &&
    validSummary(obj.finalAssessment) &&
    (obj.missedContactHours === undefined ||
      (typeof obj.missedContactHours === 'number' && Number.isInteger(obj.missedContactHours) && obj.missedContactHours >= 0)) &&
    Array.isArray(obj.gradedActivities) &&
    obj.gradedActivities.every(validActivity);
}

export class AcademicError extends Error {
  readonly status: number;

  constructor(status: number) {
    super('Не удалось загрузить учебные данные');
    this.status = status;
  }
}
