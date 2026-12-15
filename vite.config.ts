import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { createLogger, defineConfig, loadEnv } from 'vite';
import type { ProxyOptions } from 'vite';
import { academicProxy } from './tools/academic-proxy.ts';
import { devMocks } from './tools/dev-mocks.ts';
import { protectAssistant } from './tools/protect-assistant.ts';
import { SCHEDULE_CALENDAR_ENDPOINT, SCHEDULE_SEARCH_ENDPOINT } from './src/api/schedule.ts';

/* Браузер ходит в свой origin, ключ шлюза остаётся на сервере: прокси доклеивает заголовок
   из .env.local (файл с суффиксом .local в git не попадает). Значения без префикса VITE_
   в клиентский бандл не попадают вообще. */
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.ASSISTANT_URL;
  const scheduleTarget = env.ASSISTANT_SCHEDULE_URL || target;
  const key = env.ASSISTANT_KEY;
  const assistantChecksSession = Boolean(target) && env.ASSISTANT_SESSION_AUTH === 'true';
  const identity = env.IDENTITY_URL || 'http://127.0.0.1:8084';
  const origin = env.AUTH_WEB_ORIGIN || 'http://localhost:5173';
  const logger = createLogger();
  const logError = logger.error.bind(logger);
  logger.error = (message, options) => logError(
    message.replace(/(\/api\/auth\/[^\s?]*)\?[^\s]*/g, '$1'),
    options,
  );

  function assistantProxy(upstream: string, checkSession: boolean): ProxyOptions {
    return {
      target: upstream,
      changeOrigin: true,
      headers: key ? { 'X-Assistant-Key': key } : {},
      configure: (proxy) => {
        proxy.on('proxyReq', (request, incoming) => {
          request.removeHeader('cookie');
          request.removeHeader('authorization');
          request.removeHeader('x-assistant-require-session');
          if (checkSession) {
            request.setHeader('X-Assistant-Require-Session', '1');
            const authorization = incoming.headers.authorization;
            const cookies = incoming.headers.cookie?.split(';').map((value) => value.trim())
              .filter((value) => value.startsWith('__Host-mytpu_session='));
            if (authorization) request.setHeader('Authorization', authorization);
            else if (cookies?.length === 1) request.setHeader('Cookie', cookies[0]);
          }
          if (key) request.setHeader('X-Assistant-Key', key);
          else request.removeHeader('x-assistant-key');
        });
      },
    };
  }

  return {
    plugins: [
      react(),
      ...(command === 'serve' && env.DEV_MOCKS !== 'false'
        ? [
            devMocks({
              identityConfigured: Boolean(env.IDENTITY_URL),
              identityUrl: identity,
              academicConfigured: Boolean(env.ACADEMIC_GATEWAY_URL),
              scheduleConfigured: Boolean(scheduleTarget),
              assistantConfigured: Boolean(target),
            }),
          ]
        : []),
      academicProxy(env.ACADEMIC_GATEWAY_URL, env.ACADEMIC_MCP_KEY, origin),
      protectAssistant(identity, origin, Boolean(scheduleTarget)),
    ],
    customLogger: logger,
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      strictPort: true,
      proxy: {
        '/api/auth': { target: identity, changeOrigin: true },
        ...(target ? {
          '^/api/ai/chat(?:/stream)?$': assistantProxy(target, assistantChecksSession),
        } : {}),
        ...(scheduleTarget ? {
          [`^(?:${SCHEDULE_SEARCH_ENDPOINT}|${SCHEDULE_CALENDAR_ENDPOINT})(?:\\?|$)`]: {
            ...assistantProxy(scheduleTarget, true),
            proxyTimeout: 22_000,
          },
        } : {}),
      },
    },
  };
});
