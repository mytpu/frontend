import { useEffect, useState } from 'react';

import { Icon } from '@/shared/ui/Icon';

import { mondayIso, monthGrid, parseIso } from './scheduleAgenda';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

interface WeekCalendarPopoverProps {
  selectedIso: string;
  todayIso: string;
  onPick: (iso: string) => void;
  onToday: () => void;
  onClose: () => void;
}

export function WeekCalendarPopover({
  selectedIso,
  todayIso,
  onPick,
  onToday,
  onClose,
}: WeekCalendarPopoverProps) {
  const anchor = parseIso(selectedIso);
  const [view, setView] = useState({ year: anchor.getFullYear(), month: anchor.getMonth() });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeWeek = mondayIso(selectedIso);
  const cells = monthGrid(view.year, view.month);

  function shiftMonth(delta: number) {
    setView((current) => {
      const next = new Date(current.year, current.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  return (
    <div className="agenda__popover" role="dialog" aria-label="Выбор даты и недели">
      <div className="agenda__cal-head">
        <button
          className="agenda__cal-nav"
          type="button"
          aria-label="Предыдущий месяц"
          onClick={() => shiftMonth(-1)}
        >
          <Icon name="arrow" size={15} className="agenda__arrow--back" />
        </button>
        <span className="agenda__cal-title">
          {MONTHS[view.month]} {view.year}
        </span>
        <button
          className="agenda__cal-nav"
          type="button"
          aria-label="Следующий месяц"
          onClick={() => shiftMonth(1)}
        >
          <Icon name="arrow" size={15} />
        </button>
      </div>

      <div className="agenda__cal-grid" role="grid" aria-label="Дни месяца">
        {WEEKDAYS.map((wd) => (
          <span key={wd} className="agenda__cal-wd">
            {wd}
          </span>
        ))}
        {cells.map((cell) => (
          <button
            key={cell.iso}
            type="button"
            className="agenda__cal-day"
            data-outside={!cell.inMonth || undefined}
            data-week={cell.weekStartIso === activeWeek || undefined}
            data-today={cell.iso === todayIso || undefined}
            data-selected={cell.iso === selectedIso || undefined}
            aria-label={cell.iso}
            aria-pressed={cell.iso === selectedIso}
            onClick={() => {
              onPick(cell.iso);
              onClose();
            }}
          >
            {cell.day}
          </button>
        ))}
      </div>

      <div className="agenda__cal-foot">
        <button
          type="button"
          className="agenda__cal-today"
          onClick={() => {
            onToday();
            onClose();
          }}
        >
          Сегодня
        </button>
      </div>
    </div>
  );
}
