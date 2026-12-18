/** Перевод баллов ТПУ в оценку для зачёта, дифзачёта, экзамена или сессии. */

export type GradeTone = 'ok' | 'warn' | 'low';

export interface GradeConversion {
  label: string;
  tone: GradeTone;
  scale: 'credit' | 'exam';
}

export function convertGrade(kind: string | undefined, percent: number): GradeConversion | null {
  if (!kind?.trim()) return null;
  const value = kind.toLowerCase().replace(/ё/g, 'е');
  const score = Math.max(0, Math.min(100, Math.round(percent)));
  const isExam = /(дифф|diff|экзам|exam|сесси|session|graded|оценк)/.test(value);
  const isCredit = /(зач[её]т|credit|pass)/.test(value);

  if (isExam) {
    if (score >= 90) return { label: '5', tone: 'ok', scale: 'exam' };
    if (score >= 70) return { label: '4', tone: 'ok', scale: 'exam' };
    if (score >= 55) return { label: '3', tone: 'warn', scale: 'exam' };
    return { label: 'Не аттестован', tone: 'low', scale: 'exam' };
  }

  if (isCredit) {
    return score >= 55
      ? { label: 'Зачёт', tone: 'ok', scale: 'credit' }
      : { label: 'Не зачтено', tone: 'low', scale: 'credit' };
  }

  return null;
}

/** Короткая подпись вида контроля для пилюль и строк: длинный «Дифференцированный зачёт» не влезает. */
export function shortKind(kind: string | undefined): string | undefined {
  if (!kind) return kind;
  return kind.replace(/^Дифференцированный\s+зач[её]т$/i, 'Диф. зачёт');
}
