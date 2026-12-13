import { useEffect, useState } from 'react';

/** Значение CSS-токена с корня документа: тема переключается атрибутом `data-theme`. */
export function readThemeColor(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

/** То же значение как состояние React: перечитывается, когда тема сменилась. */
export function useThemeColor(name: string, fallback: string): string {
  const [color, setColor] = useState(() => readThemeColor(name, fallback));

  useEffect(() => {
    const observer = new MutationObserver(() => setColor(readThemeColor(name, fallback)));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, [name, fallback]);

  return color;
}
