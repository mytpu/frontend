import { useCallback, useEffect, useRef, type ReactNode } from 'react';

import { useAsync } from '@/shared/lib/useAsync';
import { Logo } from '@/shared/ui/Logo';
import { Skeleton } from '@/shared/ui/Card';

import { loadViewer, SESSION_CHANNEL, SESSION_EXPIRED, ViewerContext } from './session';

import './signin.css';

export function SessionGate({ children }: { children: ReactNode }) {
  const { state, reload } = useAsync(loadViewer);
  const failedLogin = new URLSearchParams(window.location.search).has('login_error');
  const authenticated = state.status === 'ready' && state.data !== null;
  const checking = useRef(false);

  /** Не сбрасывает экран при ложном 401 от дочернего сервиса: проверяет сессию в фоне. */
  const verifySession = useCallback(() => {
    if (!authenticated) {
      reload();
      return;
    }
    if (checking.current) return;
    checking.current = true;
    void loadViewer()
      .then((viewer) => {
        if (!viewer) reload();
      })
      .catch(() => {})
      .finally(() => {
        checking.current = false;
      });
  }, [authenticated, reload]);

  useEffect(() => {
    const recheckRestoredPage = (event: PageTransitionEvent) => { if (event.persisted) verifySession(); };
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(SESSION_CHANNEL);
    if (channel) channel.onmessage = ({ data }) => { if (data === SESSION_EXPIRED) verifySession(); };
    window.addEventListener(SESSION_EXPIRED, verifySession);
    window.addEventListener('pageshow', recheckRestoredPage);
    return () => {
      channel?.close();
      window.removeEventListener(SESSION_EXPIRED, verifySession);
      window.removeEventListener('pageshow', recheckRestoredPage);
    };
  }, [verifySession]);

  if (state.status === 'ready' && state.data) {
    return <ViewerContext.Provider value={state.data}>{children}</ViewerContext.Provider>;
  }

  return (
    <main className="signin">
      <section className="signin__card">
        <Logo withText />
        <h1>Вход в «Мой ТПУ»</h1>
        {state.status === 'loading' ? (
          <div className="signin__skeleton" role="status" aria-live="polite">
            <span className="sr-only">Проверяем сессию…</span>
            <Skeleton lines={3} />
          </div>
        ) : null}
        {state.status === 'error' ? (
          <>
            <p role="alert">{state.message}</p>
            <button type="button" className="btn btn--contrast" onClick={reload}>Повторить</button>
          </>
        ) : null}
        {state.status === 'ready' ? (
          <>
            {failedLogin ? <p role="alert">Вход не завершён. Попробуйте снова.</p> : null}
            <a className="btn btn--contrast" href="/api/auth/start">Войти через ТПУ</a>
          </>
        ) : null}
      </section>
    </main>
  );
}
