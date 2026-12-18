import type { AcademicData, AcademicResource } from '../academic';

/* Макет для проверки вёрстки оценок и посещений: включается явным `?demo=1` и подставляется,
   если API вернул пусто или ошибку; настоящие записи всегда важнее. */

const GRADES = [
  { subject: 'Математика 3.3 для ИТ', score: 86, maxScore: 100, kind: 'Экзамен' },
  { subject: 'Физика 2.8 для ИТ', score: 74, maxScore: 100, kind: 'Зачёт' },
  { subject: 'Программирование мобильных приложений', score: 92, maxScore: 100, kind: 'Сессия' },
  { subject: 'Элективные дисциплины по физической культуре и спорту', score: 68, maxScore: 100, kind: 'Дифференцированный зачёт' },
];

const ABSENCES = [
  { subject: 'Математика 3.3 для ИТ', absence: 2, absenceAll: 28, kind: 'Экзамен' },
  { subject: 'Физика 2.8 для ИТ', absence: 0, absenceAll: 24, kind: 'Зачёт' },
  { subject: 'Программирование мобильных приложений', absence: 4, absenceAll: 32, kind: 'Сессия' },
  { subject: 'Элективные дисциплины по физической культуре и спорту', absence: 1, absenceAll: 16, kind: 'Дифференцированный зачёт' },
];

export function previewAcademic(resource: AcademicResource): AcademicData | null {
  if (resource === 'grades') return { resource, source: 'mock', items: GRADES };
  if (resource === 'absences') return { resource, source: 'mock', items: ABSENCES };
  return null;
}
