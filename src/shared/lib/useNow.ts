import { useEffect, useState } from 'react';

/** Текущее время: обновляется раз в минуту и когда вкладку снова открыли. */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, intervalMs);

    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [intervalMs]);

  return now;
}

/** Минуты от начала суток: время в расписании хранится строками «ЧЧ:ММ». */
export function minutesSinceMidnight(value: string | Date): number {
  if (value instanceof Date) return value.getHours() * 60 + value.getMinutes();
  const [hours, mins] = value.split(':').map(Number);
  return hours * 60 + mins;
}
