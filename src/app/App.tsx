import { BrowserRouter, Route, Routes } from 'react-router-dom';

import { SessionGate } from '@/auth/SessionGate';
import { CampusMapPage } from '@/map/CampusMapPage';
import { AcademicsPage } from '@/pages/AcademicsPage';
import { AssistantPage } from '@/pages/AssistantPage';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { SchedulePage } from '@/pages/SchedulePage';
import { ServicesPage } from '@/pages/ServicesPage';
import { ShardField } from '@/shared/ui/ShardField';

import { AppShell } from './AppShell';

export function App() {
  return (
    <>
      {/* Фон-треугольники живут вне роутера: они одинаковы на всех экранах, включая вход. */}
      <ShardField />
      <SessionGate>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<HomePage />} />
              <Route path="assistant" element={<AssistantPage />} />
              <Route path="schedule" element={<SchedulePage />} />
              <Route path="academics" element={<AcademicsPage />} />
              <Route path="map" element={<CampusMapPage />} />
              <Route path="services" element={<ServicesPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </SessionGate>
    </>
  );
}
