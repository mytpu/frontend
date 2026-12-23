import { Link } from 'react-router-dom';

import { useShell } from '@/app/shellContext';
import { Icon } from '@/shared/ui/Icon';
import type { IconName } from '@/shared/ui/Icon';
import { PageHeader } from '@/shared/ui/PageHeader';

import './not-found.css';

const SECTIONS: { to: string; label: string; icon: IconName }[] = [
  { to: '/schedule', label: 'Расписание', icon: 'calendar' },
  { to: '/academics', label: 'Учёба', icon: 'docs' },
  { to: '/map', label: 'Кампус', icon: 'map' },
  { to: '/services', label: 'Сервисы', icon: 'services' },
  { to: '/assistant', label: 'Помощник', icon: 'chat' },
];

/** Несуществующий адрес: вместо ошибки или чужого экрана — понятный 404 и выходы из него. */
export function NotFoundPage() {
  const { openPalette } = useShell();

  return (
    <>
      <PageHeader eyebrow="Ошибка 404" title="Страница не найдена" />

      <section className="not-found">
        <p className="not-found__code" aria-hidden="true">
          404
        </p>

        <div className="not-found__body">
          <p className="not-found__lead">
            Такой страницы нет: возможно, в адресе опечатка или страница переехала.
          </p>
          <p className="not-found__text">
            Вернитесь на главную или откройте нужный раздел. Найти экран можно и через поиск — он открывается по Ctrl K.
          </p>
          <div className="not-found__actions">
            <Link className="btn btn--contrast" to="/">
              На главную
              <Icon name="arrow" size={15} />
            </Link>
            <button className="btn btn--outline" type="button" onClick={openPalette}>
              <Icon name="search" size={15} />
              Найти раздел
            </button>
          </div>
        </div>

        <nav className="not-found__links" aria-label="Разделы Моего ТПУ">
          {SECTIONS.map((section) => (
            <Link className="not-found__link" key={section.to} to={section.to}>
              <Icon name={section.icon} size={16} />
              {section.label}
            </Link>
          ))}
        </nav>
      </section>
    </>
  );
}
