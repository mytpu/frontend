import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';

import { api } from '@/api/client';
import { initials, useViewer } from '@/auth/session';
import { useAsync } from '@/shared/lib/useAsync';
import { useTheme } from '@/shared/theme/useTheme';
import { Icon } from '@/shared/ui/Icon';
import { Logo } from '@/shared/ui/Logo';

import { AskBar } from './AskBar';
import { CommandPalette } from './CommandPalette';
import type { PaletteItem } from './CommandPalette';
import { NotificationsDrawer } from './NotificationsDrawer';
import { MOBILE_NAV, NAV } from './nav';
import { ShellContext } from './shellContext';

import './AppShell.css';
import '@/design/paper.css';

export function AppShell() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [photoFailed, setPhotoFailed] = useState(false);

  const me = useViewer();
  const notifications = useAsync(api.notifications);
  const services = useAsync(api.services);
  const actions = useAsync(api.quickActions);
  const { mode, toggle } = useTheme();
  const navigate = useNavigate();

  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;

    const warm = () => {
      void import('@/map/CampusMapScene');
      void import('@/map/campus').then((mod) => mod.preloadCampus());
    };
    const idleWindow = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (idleWindow.requestIdleCallback && idleWindow.cancelIdleCallback) {
      const id = idleWindow.requestIdleCallback(warm, { timeout: 2500 });
      return () => idleWindow.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 1500);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const unread = useMemo(() => {
    if (notifications.state.status !== 'ready') return null;
    return notifications.state.data.filter((item) => item.unread && !readIds.includes(item.id)).length;
  }, [notifications.state, readIds]);

  const paletteItems = useMemo<PaletteItem[]>(() => {
    const direct: PaletteItem[] = [
      {
        id: 'act-theme',
        title: mode === 'light' ? 'Тема: графит' : 'Тема: светлая',
        group: 'Действия',
        hint: 'сменить оформление',
        run: toggle,
      },
      {
        id: 'act-board',
        title: 'Настроить доску',
        group: 'Действия',
        hint: 'скрыть или вернуть виджеты',
        run: () => navigate('/?board=config'),
      },
      {
        id: 'act-bell',
        title: 'Уведомления',
        group: 'Действия',
        hint: unread ? `непрочитанных: ${unread}` : 'открыть ленту',
        run: () => setDrawerOpen(true),
      },
    ];

    const pages: PaletteItem[] = NAV.map((item) => ({
      id: `page-${item.to}`,
      title: item.label,
      group: 'Разделы',
      to: item.to,
    }));

    const buildings: PaletteItem[] = [
      { id: 'map-10', title: 'Корпус 10', group: 'Кампус', hint: 'на карте', to: '/map?focus=bldg_10' },
      { id: 'map-main', title: 'Главный корпус', group: 'Кампус', hint: 'на карте', to: '/map?focus=bldg_main' },
      { id: 'map-ntb', title: 'НТБ', group: 'Кампус', hint: 'на карте', to: '/map?focus=bldg_ntb' },
    ];

    const serviceItems: PaletteItem[] =
      services.state.status === 'ready'
        ? services.state.data.map((service) => ({
            id: `service-${service.id}`,
            title: service.title,
            group: 'Сервисы',
            hint: service.subtitle,
            to: '/services',
          }))
        : [];

    const askItems: PaletteItem[] =
      actions.state.status === 'ready'
        ? actions.state.data.map((action) => ({
            id: `ask-${action.id}`,
            title: action.title,
            group: 'Спросить помощника',
            hint: action.prompt,
            to: `/assistant?q=${encodeURIComponent(action.prompt)}`,
          }))
        : [];

    return [...direct, ...pages, ...buildings, ...serviceItems, ...askItems];
  }, [actions.state, mode, navigate, services.state, toggle, unread]);

  const shell = useMemo(
    () => ({
      openPalette: () => setPaletteOpen(true),
      openNotifications: () => setDrawerOpen(true),
      unread,
    }),
    [unread],
  );


  return (
    <ShellContext.Provider value={shell}>
      <div className="paper" aria-hidden="true">
        <span className="paper__sheet paper__sheet--a" />
        <span className="paper__sheet paper__sheet--b" />
        <span className="paper__sheet paper__sheet--c" />
        <span className="paper__sheet paper__sheet--d" />
      </div>

      <div className="shell">
        <a className="skip-link" href="#main">
          Перейти к содержимому
        </a>

        <aside className="rail">
          <NavLink className="rail__logo" to="/" end aria-label="Мой ТПУ — на главную">
            <Logo withText />
          </NavLink>

          <nav className="rail__nav" aria-label="Основная навигация">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `nav-item${isActive ? ' nav-item--active' : ''}`}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="rail__spacer" />

          <button
            className="rail__theme"
            type="button"
            aria-label={mode === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему'}
            onClick={(event) => {
              toggle();
              if (event.detail > 0) event.currentTarget.blur();
            }}
          >
            <Icon name={mode === 'light' ? 'moon' : 'sun'} size={18} />
            <span>{mode === 'light' ? 'Графит' : 'Светлая'}</span>
          </button>

          <NavLink className="rail__me" to="/profile">
            <span className="avatar" aria-hidden="true">
              {me.photo && !photoFailed ? (
                <img src={me.photo} alt="" referrerPolicy="no-referrer" onError={() => setPhotoFailed(true)} />
              ) : (
                initials(me.name)
              )}
            </span>
            <span className="rail__who">
              <span className="rail__name">{me.name}</span>
            </span>
          </NavLink>
        </aside>

        <main className="shell__main" id="main">
          <Outlet />
          <AskBar />
        </main>

        <nav className="tabs" aria-label="Навигация на телефоне">
          {MOBILE_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => `tab${isActive ? ' tab--active' : ''}`}
            >
              <Icon name={item.icon} size={22} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={paletteItems} />

        <NotificationsDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          items={notifications.state.status === 'ready' ? notifications.state.data : []}
          readIds={readIds}
          onReadAll={() =>
            setReadIds(
              notifications.state.status === 'ready'
                ? notifications.state.data.map((item) => item.id)
                : [],
            )
          }
          loading={notifications.state.status === 'loading'}
          error={notifications.state.status === 'error' ? notifications.state.message : null}
        />
      </div>
    </ShellContext.Provider>
  );
}
