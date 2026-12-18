import { useEffect, useState } from 'react';

import { SESSION_EXPIRED, useViewer } from '@/auth/session';

import { AcademicError, loadAcademic, type AcademicData, type AcademicResource } from './academic';

type State = { status: 'loading' | 'absent' } | { status: 'ready'; data: AcademicData } |
  { status: 'error'; message: string; canRetry: boolean };

function failure(error: unknown): State {
  const status = error instanceof AcademicError ? error.status : undefined;
  switch (status) {
    case 401:
      return { status: 'error', canRetry: true, message: 'Сервис не принял сессию. Попробуйте обновить.' };
    case 403:
      return { status: 'error', canRetry: false, message: 'У этой учётной записи нет доступа к учебным данным.' };
    case 429:
      return { status: 'error', canRetry: true, message: 'Слишком много запросов. Попробуйте позже.' };
    case 504:
      return { status: 'error', canRetry: true, message: 'Источник учебных данных не ответил вовремя.' };
    default:
      return { status: 'error', canRetry: true, message: 'Не удалось загрузить учебные данные.' };
  }
}

export function useAcademic(resource: AcademicResource, visit = 0, date?: string) {
  const { id } = useViewer();
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<{
    id: string; resource: AcademicResource; visit: number; attempt: number; date?: string; state: State;
  }>();

  useEffect(() => {
    const request = new AbortController();
    const save = (state: State) => {
      if (!request.signal.aborted) setSnapshot({ id, resource, visit, attempt, date, state });
    };
    void loadAcademic(resource, request.signal, date).then((data) => {
      save(data ? { status: 'ready', data } : { status: 'absent' });
    }).catch((error: unknown) => {
      if (request.signal.aborted) return;
      if (error instanceof AcademicError && error.status === 401) {
        window.dispatchEvent(new Event(SESSION_EXPIRED));
      }
      save(failure(error));
    });
    return () => request.abort();
  }, [id, resource, visit, attempt, date]);

  const state: State = snapshot?.id === id && snapshot.resource === resource &&
    snapshot.visit === visit && snapshot.attempt === attempt && snapshot.date === date
    ? snapshot.state
    : { status: 'loading' };
  return { state, reload: () => setAttempt((value) => value + 1) };
}
