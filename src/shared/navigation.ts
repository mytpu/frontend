const SCHEDULE_ORIGIN = 'https://rasp.tpu.ru';
const OAUTH_ORIGIN = 'https://oauth.tpu.ru';

function parseUrl(value: unknown): URL | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.username || url.password ? null : url;
  } catch {
    return null;
  }
}

export function cardUrl(value: unknown, kind: 'schedule' | 'document'): string | null {
  const url = parseUrl(value);
  if (!url || url.protocol !== 'https:' || url.port) return null;
  const allowed = kind === 'schedule'
    ? url.origin === SCHEDULE_ORIGIN
    : url.hostname === 'tpu.ru' || url.hostname.endsWith('.tpu.ru');
  return allowed ? url.href : null;
}

export function logoutUrl(value: unknown, currentOrigin: string): string {
  const url = parseUrl(value);
  if (url?.origin === OAUTH_ORIGIN && url.pathname === '/auth/logout') {
    const destinations = url.searchParams.getAll('redirect');
    if (destinations.length === 1 && parseUrl(destinations[0])?.origin === currentOrigin) return url.href;
  }
  if (url?.origin === currentOrigin && (url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    return url.href;
  }
  return '/';
}
