import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

import { ACADEMIC_ENDPOINT } from '../src/api/academic.ts';
import { TIMETABLE } from '../src/api/mock/timetable.ts';
import { SCHEDULE_CALENDAR_ENDPOINT, SCHEDULE_SEARCH_ENDPOINT } from '../src/api/schedule.ts';

export interface DevMockFlags {
  identityConfigured: boolean;
  identityUrl: string;
  academicConfigured: boolean;
  scheduleConfigured: boolean;
  assistantConfigured: boolean;
}

const DEV_STUDENT = {
  id: 'dev-student',
  name: 'Анна Ковалёва',
  email: 'anna.kovaleva@tpu.ru',
  group: '8К31',
} as const;

const WEEKDAYS_ENUM = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'] as const;

const ACADEMIC_SCHEDULE = TIMETABLE.flatMap((pairs, dayIndex) =>
  pairs.map((pair) => ({
    dayOfWeek: WEEKDAYS_ENUM[dayIndex] ?? 'MONDAY',
    start: pair.start,
    end: pair.end,
    subject: pair.subject,
    room: pair.room,
    ...(pair.building ? { building: pair.building } : {}),
    ...(pair.kind ? { kind: pair.kind } : {}),
    ...(pair.teacher ? { teacher: pair.teacher } : {}),
  })),
);

const ACADEMIC_GRADES = [
  { subject: 'Программирование', score: 92, maxScore: 100, kind: 'Экзамен' },
  { subject: 'Математический анализ', score: 86, maxScore: 100, kind: 'Сессия' },
  { subject: 'Физика', score: 78, maxScore: 100, kind: 'Дифференцированный зачёт' },
  { subject: 'Английский язык', score: 88, maxScore: 100, kind: 'Зачёт' },
  { subject: 'История России', score: 81, maxScore: 100, kind: 'Экзамен' },
];

const ACADEMIC_ABSENCES = [
  { subject: 'Программирование', absence: 2, absenceAll: 32, kind: 'Экзамен' },
  { subject: 'Математический анализ', absence: 0, absenceAll: 28, kind: 'Сессия' },
  { subject: 'Физика', absence: 4, absenceAll: 24, kind: 'Дифференцированный зачёт' },
  { subject: 'Английский язык', absence: 1, absenceAll: 16, kind: 'Зачёт' },
  { subject: 'История России', absence: 0, absenceAll: 20, kind: 'Экзамен' },
];

function recentIsoDate(daysAgo: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

function academicAttendance() {
  return [
    { date: recentIsoDate(1), subject: 'Программирование', status: 'present' },
    { date: recentIsoDate(2), subject: 'Математический анализ', status: 'present' },
    { date: recentIsoDate(3), subject: 'Физика', status: 'absent' },
    { date: recentIsoDate(4), subject: 'Английский язык', status: 'present' },
  ];
}

function json(response: ServerResponse, status: number, body: object) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function shiftIso(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return toIsoDate(date);
}

function mondayIso(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  const offset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - offset);
  return toIsoDate(date);
}

function buildCalendar(group: string, view: 'day' | 'week', dateInput?: string) {
  const today = toIsoDate(new Date());
  const selectedDate = dateInput && /^\d{4}-\d{2}-\d{2}$/.test(dateInput) ? dateInput : today;
  const weekStart = mondayIso(selectedDate);
  const minDate = shiftIso(today, -28);
  const maxDate = shiftIso(today, 28);

  const dayList =
    view === 'week'
      ? Array.from({ length: 7 }, (_, index) => shiftIso(weekStart, index))
      : [selectedDate];

  const days = dayList.map((iso) => {
    const weekday = (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;
    const pairs = TIMETABLE[weekday] ?? [];
    return {
      date: iso,
      lessons: pairs.map((pair) => ({
        start: pair.start,
        end: pair.end,
        subject: pair.subject,
        kind: pair.kind,
        teacher: pair.teacher ?? null,
        building: `Корпус ${pair.building}`,
        room: pair.room,
      })),
    };
  });

  return {
    group,
    source: 'demo' as const,
    timeZone: 'Asia/Tomsk' as const,
    selectedDate,
    weekStart,
    minDate,
    maxDate,
    days,
  };
}

function searchMockSchedule(query: string) {
  const needle = query.trim().toLowerCase();
  const catalog = [
    { name: '8К31', kind: 'группа', hint: 'ИШИТР · 3 курс', url: 'https://rasp.tpu.ru/redirect/kalendar.html?hash=8k31' },
    { name: 'Аудитория 403', kind: 'аудитория', hint: 'Учебный корпус № 10, 4 этаж', url: 'https://rasp.tpu.ru/redirect/kalendar.html?hash=403-10' },
    { name: 'Аудитория 218', kind: 'аудитория', hint: 'Учебный корпус № 9, 2 этаж', url: 'https://rasp.tpu.ru/redirect/kalendar.html?hash=218-9' },
    { name: 'Иванова М. П.', kind: 'преподаватель', hint: 'Математический анализ', url: 'https://rasp.tpu.ru/redirect/kalendar.html?hash=ivanova' },
    { name: 'Ким А. В.', kind: 'преподаватель', hint: 'Программирование', url: 'https://rasp.tpu.ru/redirect/kalendar.html?hash=kim' },
    { name: 'Петров С. А.', kind: 'преподаватель', hint: 'Физика', url: 'https://rasp.tpu.ru/redirect/kalendar.html?hash=petrov' },
    { name: 'Смирнова О. В.', kind: 'преподаватель', hint: 'Английский язык', url: 'https://rasp.tpu.ru/redirect/kalendar.html?hash=smirnova' },
  ];

  const items = needle
    ? catalog.filter((entry) => `${entry.name} ${entry.kind} ${entry.hint}`.toLowerCase().includes(needle))
    : catalog;
  return { total: items.length, items };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function sse(response: ServerResponse, event: string, data: object) {
  response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

async function handleMockChat(request: IncomingMessage, response: ServerResponse, streaming: boolean) {
  const body = await readJsonBody(request);
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) {
    json(response, 400, { error: 'invalid_arguments', message: 'Пустое сообщение' });
    return;
  }

  const conversationId = typeof body.conversationId === 'string' && body.conversationId
    ? body.conversationId
    : crypto.randomUUID();

  const text = message.toLowerCase();
  const isRasp = /корпус|аудитор|групп|препод|расписан|завтра|403|8к31/.test(text);
  const answer = isRasp
    ? 'Аудитория 403 находится в учебном корпусе № 10 (пр. Ленина, 2), 4 этаж. Расписание занятий для группы 8К31 смотрите в карточке ниже.'
    : 'Запись на курс в Moodle: откройте lms.tpu.ru, войдите через ТПУ, найдите курс в каталоге и нажмите «Записаться».';
  const sources = isRasp
    ? [{ title: 'Расписание ТПУ — rasp.tpu.ru', url: 'https://rasp.tpu.ru' }]
    : [{ title: 'Как записаться на курс в Moodle — devdocs.tpu.ru', url: 'https://devdocs.tpu.ru/moodle/enrol' }];

  if (!streaming) {
    json(response, 200, { message: answer, conversationId, sources });
    return;
  }

  response.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });

  sse(response, 'meta', { conversation_id: conversationId, message_id: crypto.randomUUID(), request_id: crypto.randomUUID() });
  sse(response, 'status', { stage: 'thinking', label: 'Разбираю вопрос' });
  await sleep(180);

  sse(response, 'status', { stage: 'tools', label: isRasp ? 'Ищу в расписании ТПУ' : 'Ищу в документах ТПУ' });
  await sleep(220);

  if (isRasp) {
    sse(response, 'card', {
      tool: 'rasp_find',
      summary: 'Нашлись совпадения в расписании ТПУ (демо-ответ).',
      data: searchMockSchedule(message),
      hint: 'В режиме npm run dev отвечают локальные моки.',
    });
  } else {
    sse(response, 'card', {
      tool: 'docs_search',
      summary: 'Нашлась инструкция в базе знаний ТПУ (демо-ответ).',
      data: {
        found: true,
        hits: [
          {
            title: 'Как записаться на курс в Moodle',
            section: 'Электронное обучение',
            url: 'https://devdocs.tpu.ru/moodle/enrol',
            excerpt: 'Откройте lms.tpu.ru, войдите через ТПУ, найдите курс в каталоге и нажмите «Записаться».',
          },
        ],
      },
    });
  }

  sse(response, 'sources', sources);
  for (const word of answer.split(' ')) {
    sse(response, 'delta', { text: `${word} ` });
    await sleep(16);
  }
  sse(response, 'done', { finish: 'stop' });
  response.end();
}

async function identityReachable(identityUrl: string): Promise<boolean> {
  try {
    const response = await fetch(new URL('/api/auth/me', identityUrl), {
      redirect: 'manual',
      signal: AbortSignal.timeout(400),
    });
    await response.body?.cancel();
    return true;
  } catch {
    return false;
  }
}

/** Локальные моки только для `npm run dev`, когда реальные сервисы не подняты. */
export function devMocks(flags: DevMockFlags): Plugin {
  return {
    name: 'mytpu-dev-mocks',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const rawUrl = request.url ?? '';
        const [path] = rawUrl.split('?');

        if (path === '/api/auth/me' || path === '/api/auth/logout' || path === '/api/auth/start') {
          if (flags.identityConfigured || (await identityReachable(flags.identityUrl))) {
            next();
            return;
          }
          if (path === '/api/auth/me') {
            json(response, 200, { id: DEV_STUDENT.id, name: DEV_STUDENT.name, email: DEV_STUDENT.email });
            return;
          }
          if (path === '/api/auth/logout') {
            json(response, 200, { redirect: '/' });
            return;
          }
          response.writeHead(302, { Location: '/' });
          response.end();
          return;
        }

        if (path.startsWith(ACADEMIC_ENDPOINT + '/') && !flags.academicConfigured) {
          const resource = path.slice(ACADEMIC_ENDPOINT.length + 1);
          if (resource === 'schedule') {
            json(response, 200, { source: 'mock', items: ACADEMIC_SCHEDULE });
            return;
          }
          if (resource === 'grades') {
            json(response, 200, { source: 'mock', items: ACADEMIC_GRADES });
            return;
          }
          if (resource === 'attendance') {
            json(response, 200, { source: 'mock', items: academicAttendance() });
            return;
          }
          if (resource === 'absences') {
            json(response, 200, { source: 'mock', items: ACADEMIC_ABSENCES });
            return;
          }
        }

        if (path === SCHEDULE_CALENDAR_ENDPOINT && !flags.scheduleConfigured) {
          if (request.method === 'GET') {
            json(response, 200, { demoGroup: DEV_STUDENT.group });
            return;
          }
          if (request.method === 'POST') {
            const body = await readJsonBody(request);
            const group = typeof body.group === 'string' && body.group ? body.group : DEV_STUDENT.group;
            const view = body.view === 'week' ? 'week' : 'day';
            const date = typeof body.date === 'string' ? body.date : undefined;
            json(response, 200, buildCalendar(group, view, date));
            return;
          }
        }

        if (path === SCHEDULE_SEARCH_ENDPOINT && !flags.scheduleConfigured && request.method === 'POST') {
          const body = await readJsonBody(request);
          const query = typeof body.query === 'string' ? body.query : '';
          json(response, 200, searchMockSchedule(query));
          return;
        }

        if ((path === '/api/ai/chat/stream' || path === '/api/ai/chat') && !flags.assistantConfigured) {
          if (request.method === 'POST') {
            await handleMockChat(request, response, path.endsWith('/stream'));
            return;
          }
        }

        next();
      });
    },
  };
}
