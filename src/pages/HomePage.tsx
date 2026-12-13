import { useSearchParams } from 'react-router-dom';

import { useViewer } from '@/auth/session';
import { Chip } from '@/shared/ui/Card';
import { Icon } from '@/shared/ui/Icon';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Board } from '@/board/Board';
import { BoardConfigDialog } from '@/board/BoardConfigDialog';
import { useBoard } from '@/board/boardStore';
import { useNow } from '@/shared/lib/useNow';

import './HomePage.css';

function greeting(hour: number): string {
  if (hour < 5) return 'Доброй ночи';
  if (hour < 12) return 'Доброе утро';
  if (hour < 18) return 'Добрый день';
  return 'Добрый вечер';
}

const dateFormat = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });

export function HomePage() {
  const board = useBoard();
  const me = useViewer();
  const now = useNow();
  const [params, setParams] = useSearchParams();

  /* Настройка доски живёт в адресе: на неё ведёт палитра и её можно сохранить в закладку. */
  const configOpen = params.get('board') === 'config';

  function openConfig() {
    const next = new URLSearchParams(params);
    next.set('board', 'config');
    setParams(next);
  }

  function closeConfig() {
    const next = new URLSearchParams(params);
    next.delete('board');
    setParams(next, { replace: true });
  }

  const dateLabel = dateFormat.format(now);
  const visible = board.items.filter((item) => item.visible);

  return (
    <>
      <PageHeader eyebrow={dateLabel} title={`${greeting(now.getHours())}, ${me.name}`}>
        <Chip tone="demo">демо</Chip>
        <button className="btn btn--outline" type="button" onClick={openConfig}>
          <Icon name="settings" size={16} />
          Настроить доску
        </button>
      </PageHeader>

      {visible.length > 0 ? (
        <Board board={board} />
      ) : (
        <section className="home__blank">
          <h2 className="home__blank-title">На доске пусто</h2>
          <p className="home__blank-text">
            Виджеты скрыты. Верните расписание и дедлайны — или соберите доску заново.
          </p>
          <div className="home__blank-actions">
            <button className="btn btn--contrast" type="button" onClick={openConfig}>
              Выбрать виджеты
            </button>
          </div>
        </section>
      )}

      <BoardConfigDialog open={configOpen} onClose={closeConfig} board={board} />
    </>
  );
}
