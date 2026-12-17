import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

import { ACADEMIC_ENDPOINT } from '../src/api/academic.ts';

const SESSION_COOKIE = '__Host-mytpu_session';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const RESOURCES = new Set(['schedule', 'attendance', 'grades', 'absences']);
const UPSTREAM_ERRORS = new Map([
  ['session_required', 401],
  ['academic_access_denied', 403],
  ['session_application_mismatch', 403],
  ['rate_limited', 429],
  ['identity_unavailable', 503],
]);

interface AcademicEnvelope {
  result?: {
    isError?: boolean;
    structuredContent?: { source?: string; items?: unknown; error?: string };
  };
}

function reply(response: ServerResponse, status: number, body: object) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(body));
}

function sessionHeaders(request: IncomingMessage): Record<string, string> | undefined {
  const cookies = request.headers.cookie?.split(';').map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(SESSION_COOKIE + '='));
  const authorization = request.headersDistinct.authorization;
  if (authorization) {
    const bearer = authorization.length === 1 && authorization[0].startsWith('Bearer ')
      ? authorization[0].slice('Bearer '.length)
      : undefined;
    if (bearer && TOKEN.test(bearer) && !cookies?.length) return { 'X-MyTPU-Session': bearer };
    return undefined;
  }
  if (cookies?.length === 1 && TOKEN.test(cookies[0].slice(SESSION_COOKIE.length + 1))) {
    return { Cookie: cookies[0] };
  }
}

export function academicProxy(gateway: string | undefined, key: string | undefined, origin: string): Plugin {
  let endpoint: URL | undefined;
  const applicationKey = key?.trim();
  if (gateway || applicationKey) {
    if (!gateway || !applicationKey) {
      throw new Error('Для учебного демо нужны ACADEMIC_GATEWAY_URL и ACADEMIC_MCP_KEY');
    }
    if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
      throw new Error('Для учебного демо проверка сертификата шлюза обязательна');
    }
    const url = URL.parse(gateway);
    if (!url || url.protocol !== 'https:' || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) {
      throw new Error('ACADEMIC_GATEWAY_URL должен быть HTTPS origin шлюза');
    }
    endpoint = new URL('/mcp', url);
  }

  return {
    name: 'mytpu-academic-demo',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const target = URL.parse(request.url ?? '', origin);
        if (!target) {
          next();
          return;
        }
        const path = target.pathname;
        if (path !== ACADEMIC_ENDPOINT && !path.startsWith(ACADEMIC_ENDPOINT + '/')) {
          next();
          return;
        }
        const resource = path.slice(ACADEMIC_ENDPOINT.length + 1);
        if (!endpoint || !RESOURCES.has(resource)) {
          reply(response, 404, { error: 'academic_not_found' });
          return;
        }
        if (request.method !== 'GET') {
          response.setHeader('Allow', 'GET');
          reply(response, 405, { error: 'method_not_allowed' });
          return;
        }
        if (request.headers.origin && request.headers.origin !== origin) {
          reply(response, 403, { error: 'origin_forbidden' });
          return;
        }
        let date: string | undefined;
        const query = [...target.searchParams.entries()];
        if (query.length > 0) {
          const [first] = query;
          if (resource !== 'schedule' || query.length !== 1 || !first || first[0] !== 'date' || !validDate(first[1])) {
            reply(response, 400, { error: 'invalid_academic_request' });
            return;
          }
          date = first[1];
        }
        const session = sessionHeaders(request);
        if (!session) {
          reply(response, 401, { error: 'session_required' });
          return;
        }

        const timeout = AbortSignal.timeout(10_000);
        try {
          const upstream = await fetch(endpoint, {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + applicationKey,
              ...session,
            },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: 1,
              method: 'tools/call',
              params: { name: 'academic_read', arguments: { resource, ...(date ? { date } : {}) } },
            }),
            redirect: 'error',
            signal: timeout,
          });
          if (!upstream.ok) {
            await upstream.body?.cancel();
            if (upstream.status === 429) reply(response, 429, { error: 'rate_limited' });
            else reply(response, 503, { error: 'academic_unavailable' });
            return;
          }
          const envelope = await upstream.json() as AcademicEnvelope | null;
          const result = envelope?.result;
          const content = result?.structuredContent;
          if (
            result?.isError === false &&
            (content?.source === 'mock' || content?.source === 'tpu') &&
            Array.isArray(content.items)
          ) {
            reply(response, 200, { source: content.source, items: content.items });
            return;
          }
          const error = result?.isError === true ? content?.error : undefined;
          const status = error ? UPSTREAM_ERRORS.get(error) : undefined;
          reply(response, status ?? 503, { error: status ? error : 'academic_unavailable' });
        } catch {
          reply(response, timeout.aborted ? 504 : 503, {
            error: timeout.aborted ? 'upstream_timeout' : 'academic_unavailable',
          });
        }
      });
    },
  };
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
