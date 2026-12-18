export const ACADEMIC_ENDPOINT = '/api/ai/academic';

export type AcademicResource = 'schedule' | 'attendance' | 'grades' | 'absences';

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

export class AcademicError extends Error {
  readonly status: number;

  constructor(status: number) {
    super('Не удалось загрузить учебные данные');
    this.status = status;
  }
}
