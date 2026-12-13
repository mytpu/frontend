import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

/* Токены и база — первыми: иначе правила фокуса из base.css перебивают компонентные. */
import '@/design/tokens.css';
import '@/design/base.css';

import { App } from '@/app/App';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';

try {
  // Удаляем черновики, оставленные в браузере предыдущими версиями демо.
  localStorage.removeItem('mytpu.draft.v1');
} catch {
  // Браузер может запретить доступ к хранилищу.
}

const root = document.getElementById('root');
if (!root) throw new Error('Не найден #root в index.html');

createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
);
