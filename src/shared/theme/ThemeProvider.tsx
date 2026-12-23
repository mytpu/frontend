import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { ThemeContext } from './context';
import type { ThemeContextValue, ThemeMode } from './context';

/* Сохраняется только явный выбор пользователя. Старый ключ писал ещё и тему по умолчанию,
   поэтому из него переносим лишь «графит»: светлую могли не выбирать, а получить автоматически. */
const STORAGE_KEY = 'mytpu-theme-choice';
const LEGACY_STORAGE_KEY = 'mytpu-theme';

type ThemePreference = ThemeMode | 'system';

function isMode(value: string | null): value is ThemeMode {
  return value === 'light' || value === 'graphite';
}

function systemMode(): ThemeMode {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'graphite' : 'light';
}

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isMode(saved)) return saved;

    if (localStorage.getItem(LEGACY_STORAGE_KEY) === 'graphite') {
      localStorage.setItem(STORAGE_KEY, 'graphite');
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      return 'graphite';
    }
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Браузер может запретить доступ к хранилищу.
  }
  return 'system';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>(readPreference);
  const [system, setSystem] = useState<ThemeMode>(systemMode);
  const mode: ThemeMode = preference === 'system' ? system : preference;

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => setSystem(event.matches ? 'graphite' : 'light');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = mode;
  }, [mode]);

  const setMode = useCallback((next: ThemeMode) => {
    setPreference(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Браузер может запретить доступ к хранилищу.
    }
  }, []);

  const toggle = useCallback(() => {
    setMode(mode === 'light' ? 'graphite' : 'light');
  }, [mode, setMode]);

  const value = useMemo<ThemeContextValue>(() => ({ mode, setMode, toggle }), [mode, setMode, toggle]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
