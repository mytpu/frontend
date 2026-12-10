import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { RequestListener } from 'node:http';
import { test } from 'node:test';
import type { ViteDevServer } from 'vite';

import { academicProxy } from '../tools/academic-proxy.ts';
import { loadAcademic } from '../src/api/academic.ts';

test('клиент различает реальные и демонстрационные учебные данные', async (t) => {
  const items = [{ subject: 'Алгебра', score: 72, maxScore: 100 }];
  let source = 'tpu';
  t.mock.method(globalThis, 'fetch', async () => Response.json({ source, items }));
  const signal = new AbortController().signal;
  assert.deepEqual(await loadAcademic('grades', signal), { resource: 'grades', source: 'tpu', items });
  source = 'mock';
  assert.deepEqual(await loadAcademic('grades', signal), { resource: 'grades', source: 'mock', items });
  source = 'other';
  await assert.rejects(loadAcademic('grades', signal));
});

test('учебный маршрут использует ключ приложения и отдельную сессию', async (t) => {
  const origin = 'http://localhost:5173';
  const gateway = 'https://gateway.test';
  const session = '__Host-mytpu_session=' + 'A'.repeat(43);
  const fetcher = globalThis.fetch;
  const upstream = t.mock.method(globalThis, 'fetch', async (url: URL, options: RequestInit) => {
    assert.equal(url.href, gateway + '/mcp');
    assert.equal(options.redirect, 'error');
    const headers = new Headers(options.headers);
    assert.equal(headers.get('Authorization'), 'Bearer local-demo-key');
    assert.equal(headers.get('Cookie'), session);
    assert.deepEqual(JSON.parse(options.body as string).params, {
      name: 'academic_read', arguments: { resource: 'schedule' },
    });
    return Response.json({ result: { isError: true, structuredContent: { error: 'session_application_mismatch' } } });
  });
  const server = createServer();
  const plugin = academicProxy(gateway, 'local-demo-key', origin);
  if (typeof plugin.configureServer !== 'function') throw new Error('Нет обработчика учебного маршрута');
  plugin.configureServer.call({} as never, {
    middlewares: { use: (middleware: RequestListener) => server.on('request', middleware) },
  } as unknown as ViteDevServer);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const url = `http://127.0.0.1:${address.port}/api/ai/academic/schedule`;
  assert.equal((await fetcher(url)).status, 401);
  assert.equal(upstream.mock.callCount(), 0);

  const response = await fetcher(url, { headers: { Cookie: session } });
  assert.equal(response.status, 403);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await response.json(), { error: 'session_application_mismatch' });
  assert.equal(upstream.mock.callCount(), 1);
});

test('учебный шлюз настраивается только по HTTPS', () => {
  assert.throws(() => academicProxy('http://127.0.0.1', 'local-demo-key', 'http://localhost:5173'), /HTTPS/);
});
