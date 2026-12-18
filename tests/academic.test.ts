import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { RequestListener } from 'node:http';
import { test } from 'node:test';
import type { ViteDevServer } from 'vite';

import { academicProxy } from '../tools/academic-proxy.ts';
import { loadAcademic } from '../src/api/academic.ts';
import { convertGrade, shortKind } from '../src/pages/gradeConversion.ts';

test('клиент различает реальные и демонстрационные учебные данные', async (t) => {
  const items = [{ subject: 'Алгебра', score: 72, maxScore: 100 }];
  const absences = [{ subject: 'Математика', absence: 2, absenceAll: 28 }];
  let source = 'tpu';
  let invalidAbsence = false;
  t.mock.method(globalThis, 'fetch', async (url: string | URL) => {
    if (String(url).endsWith('/absences')) {
      return Response.json({
        source: 'tpu',
        items: invalidAbsence ? [{ subject: 'Математика', absence: -1, absenceAll: 28 }] : absences,
      });
    }
    return Response.json({ source, items });
  });
  const signal = new AbortController().signal;
  assert.deepEqual(await loadAcademic('grades', signal), { resource: 'grades', source: 'tpu', items });
  assert.deepEqual(await loadAcademic('absences', signal), { resource: 'absences', source: 'tpu', items: absences });
  invalidAbsence = true;
  await assert.rejects(loadAcademic('absences', signal));
  invalidAbsence = false;
  source = 'mock';
  assert.deepEqual(await loadAcademic('grades', signal), { resource: 'grades', source: 'mock', items });
  source = 'other';
  await assert.rejects(loadAcademic('grades', signal));
});

test('неделя расписания передаётся в учебный API', async (t) => {
  let requestedUrl = '';
  t.mock.method(globalThis, 'fetch', async (url: string | URL) => {
    requestedUrl = String(url);
    return Response.json({ source: 'tpu', items: [] });
  });
  const signal = new AbortController().signal;
  assert.deepEqual(await loadAcademic('schedule', signal, '2026-12-14'), {
    resource: 'schedule',
    source: 'tpu',
    items: [],
  });
  assert.equal(requestedUrl, '/api/ai/academic/schedule?date=2026-12-14');
  assert.deepEqual(await loadAcademic('absences', signal), {
    resource: 'absences',
    source: 'tpu',
    items: [],
  });
  assert.equal(requestedUrl, '/api/ai/academic/absences');
});

test('посещения принимают необязательный вид дисциплины', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    source: 'tpu',
    items: [{ subject: 'Математика', absence: 2, absenceAll: 28, kind: 'Экзамен' }],
  }));
  assert.deepEqual(await loadAcademic('absences', new AbortController().signal), {
    resource: 'absences',
    source: 'tpu',
    items: [{ subject: 'Математика', absence: 2, absenceAll: 28, kind: 'Экзамен' }],
  });
});

test('оценки без баллов допустимы, а длинный вид контроля сокращается', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    source: 'tpu',
    items: [{ subject: 'Математика', kind: 'Дифференцированный зачёт' }, { subject: 'Физика' }],
  }));
  const data = await loadAcademic('grades', new AbortController().signal);
  assert.equal(data?.items.length, 2);
  assert.equal(shortKind('Дифференцированный зачёт'), 'Диф. зачёт');
  assert.equal(shortKind('Экзамен'), 'Экзамен');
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
    const params = JSON.parse(options.body as string).params;
    if (params.arguments.resource === 'absences') {
      return Response.json({
        result: {
          isError: false,
          structuredContent: { source: 'tpu', items: [{ subject: 'Математика', absence: 2, absenceAll: 28 }] },
        },
      });
    }
    if (params.arguments.resource === 'schedule' && 'date' in params.arguments) {
      assert.deepEqual(params, { name: 'academic_read', arguments: { resource: 'schedule', date: '2026-12-14' } });
      return Response.json({ result: { isError: false, structuredContent: { source: 'tpu', items: [] } } });
    }
    assert.deepEqual(params, { name: 'academic_read', arguments: { resource: 'schedule' } });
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

  const absences = await fetcher(`http://127.0.0.1:${address.port}/api/ai/academic/absences`, {
    headers: { Cookie: session },
  });
  assert.equal(absences.status, 200);
  assert.deepEqual(await absences.json(), {
    source: 'tpu',
    items: [{ subject: 'Математика', absence: 2, absenceAll: 28 }],
  });
  assert.equal(upstream.mock.callCount(), 2);

  const week = await fetcher(`${url}?date=2026-12-14`, { headers: { Cookie: session } });
  assert.equal(week.status, 200);
  assert.deepEqual(await week.json(), { source: 'tpu', items: [] });
  assert.equal(upstream.mock.callCount(), 3);

  assert.equal((await fetcher(`${url}?date=2026-02-30`, { headers: { Cookie: session } })).status, 400);
  assert.equal(
    (await fetcher(`http://127.0.0.1:${address.port}/api/ai/academic/grades?date=2026-12-14`, {
      headers: { Cookie: session },
    })).status,
    400,
  );
  assert.equal(upstream.mock.callCount(), 3);
});

test('учебный шлюз настраивается только по HTTPS', () => {
  assert.throws(() => academicProxy('http://127.0.0.1', 'local-demo-key', 'http://localhost:5173'), /HTTPS/);
});

test('баллы переводятся в зачёт и оценку по типу дисциплины', () => {
  assert.equal(convertGrade('Зачёт', 55)?.label, 'Зачёт');
  assert.equal(convertGrade('Зачёт', 54)?.label, 'Не зачтено');
  assert.equal(convertGrade('Дифференцированный зачёт', 55)?.label, '3');
  assert.equal(convertGrade('Дифференцированный зачёт', 70)?.label, '4');
  assert.equal(convertGrade('Экзамен', 90)?.label, '5');
  assert.equal(convertGrade('Сессия', 89)?.label, '4');
  assert.equal(convertGrade('Экзамен', 54)?.label, 'Не аттестован');
  assert.equal(convertGrade(undefined, 90), null);
});
