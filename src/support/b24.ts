/* Заявка в форму № 15 ТПУ (Bitrix24). Виджет клиентский: лоадер с crm-office.tpu.ru грузится один раз
   и открывает popup по клику на служебную кнопку; отправляет заявку пользователь сам.
   Служебная кнопка создаётся в той же колонке, что и <script> лоадера — виджет вешает клик на
   следующую за скриптом кнопку (инструкция ТПУ). */

export const B24_FORM_ID = '15';
export const B24_LOADER = 'https://crm-office.tpu.ru/upload/crm/form/loader_15_6p7pd6.js';
export const B24_LOAD_ERROR = 'Не удалось загрузить форму ТПУ. Проверьте подключение и попробуйте ещё раз.';

/** Коды полей формы (лоадер 15/6p7pd6, 23.12.2026) и скрытые параметры из инструкции ТПУ. */
export const B24_FIELDS = {
  subject: 'DYNAMIC_1152_TITLE',
  text: 'DYNAMIC_1152_UF_CRM_32_COMMENTS',
  corpLogin: 'corp_login',
  sotrudnikId: 'sotrudnik_id',
  corpEmail: 'corp_email',
  phone: 'phone',
  appId: 'app_id',
} as const;

/** Константа приложения для скрытого поля app_id. */
export const B24_APP_ID = 'mytpu';

export interface TicketUser {
  id: string;
  email: string;
  login?: string | null;
}

export interface TicketDraft {
  subject: string;
  description: string;
}

export interface TicketField {
  key: string;
  value: string;
}

export interface TicketForm {
  identification?: { id?: string | number };
  getProperties?: () => Record<string, string>;
  setProperty?: (key: string, value: string) => void;
  getFields?: () => TicketFormField[];
}

export interface TicketFormField {
  name: string;
  setValues?: (values: string[]) => void;
}

export interface OpenTicketOptions {
  onError?: (message: string) => void;
}

/** Пять скрытых параметров пользователя. Пустые значения не передаём. */
export function ticketUserFields(user: TicketUser): TicketField[] {
  return [
    { key: B24_FIELDS.corpLogin, value: (user.login ?? '').trim() },
    { key: B24_FIELDS.sotrudnikId, value: user.id.trim() },
    { key: B24_FIELDS.corpEmail, value: user.email.trim() },
    { key: B24_FIELDS.phone, value: '' },
    { key: B24_FIELDS.appId, value: B24_APP_ID },
  ].filter((field) => field.value !== '');
}

/** Видимые поля заявки: тема и текст. Пустые значения не передаём. */
export function ticketDraftFields(draft: TicketDraft): TicketField[] {
  const fields: TicketField[] = [];
  const subject = draft.subject.trim();
  const text = draft.description.trim();
  if (subject !== '') fields.push({ key: B24_FIELDS.subject, value: subject });
  if (text !== '') fields.push({ key: B24_FIELDS.text, value: text });
  return fields;
}

export function ticketFields(user: TicketUser, draft: TicketDraft): TicketField[] {
  return [...ticketUserFields(user), ...ticketDraftFields(draft)];
}

/**
 * Применить поля к показанной форме: видимые поля (тема/текст) — через контроллеры полей,
 * скрытые параметры пользователя — через свойства формы; пустое свойство удаляем (инструкция ТПУ).
 */
export function applyTicketFields(form: TicketForm, fields: TicketField[]): void {
  const controls = new Map((form.getFields?.() ?? []).map((field) => [field.name, field]));
  for (const field of fields) {
    const control = controls.get(field.key);
    if (control) {
      if (field.value !== '') control.setValues?.([field.value]);
      continue;
    }
    if (field.value === '') {
      const props = form.getProperties?.();
      if (props && field.key in props) delete props[field.key];
    } else {
      form.setProperty?.(field.key, field.value);
    }
  }
}

let currentFields: TicketField[] = [];

function isForm15(form: TicketForm): boolean {
  return String(form.identification?.id ?? '') === B24_FORM_ID;
}

/** Обработчик показа формы: код пришёл от ТПУ в инструкции; вызывается виджетом. */
export function onFormShow(form: TicketForm): void {
  if (!isForm15(form) || currentFields.length === 0) return;
  // Данные пользователя и черновик нужны только до подстановки в форму — в памяти их не держим.
  const fields = currentFields;
  currentFields = [];
  applyTicketFields(form, fields);
}

interface WindowWithGate extends Window {
  __mytpuFormShowRegistered?: boolean;
}

function registerEventHandler(): void {
  if (typeof window === 'undefined') return;
  const host = window as WindowWithGate;
  if (host.__mytpuFormShowRegistered) return;
  host.__mytpuFormShowRegistered = true;
  // Виджет шлёт событие на window, форма лежит в detail.object (detail = {object, type, data}).
  window.addEventListener('b24:form:show', (event: Event) => {
    const detail = (event as CustomEvent).detail as { object?: TicketForm } | undefined;
    const form = detail?.object;
    if (form) onFormShow(form);
  });
}

let loaderScript: HTMLScriptElement | null = null;
let serviceButton: HTMLButtonElement | null = null;
let loaderContainer: HTMLDivElement | null = null;
let widgetReady = false;
let pendingOpen: (() => void) | null = null;
let pendingError: ((message: string) => void) | null = null;

const BIND_POLL_MS = 50;
const BIND_TIMEOUT_MS = 10_000;

function failTicketLoader(): void {
  const onError = pendingError;
  loaderContainer?.remove();
  loaderContainer = null;
  loaderScript = null;
  serviceButton = null;
  widgetReady = false;
  pendingOpen = null;
  pendingError = null;
  currentFields = [];
  onError?.(B24_LOAD_ERROR);
}

/** Лоадер только подгружает app.bundle.js; обработчик клика появляется после loadForms (data-b24-loaded). */
function waitForWidget(script: HTMLScriptElement, elapsed = 0): void {
  if (loaderScript !== script) return;
  if (script.hasAttribute('data-b24-loaded')) {
    widgetReady = true;
    const open = pendingOpen;
    pendingOpen = null;
    pendingError = null;
    open?.();
    return;
  }
  if (elapsed >= BIND_TIMEOUT_MS) {
    failTicketLoader();
    return;
  }
  window.setTimeout(() => waitForWidget(script, elapsed + BIND_POLL_MS), BIND_POLL_MS);
}

/** Лоадер и кнопку вставляем один раз; кнопку не пересоздаём (React её не трогает). */
export function ensureTicketLoader(): void {
  if (typeof document === 'undefined' || loaderScript) return;
  registerEventHandler();
  const script = document.createElement('script');
  script.src = B24_LOADER;
  script.async = true;
  script.dataset.b24Form = 'click/15/6p7pd6';
  script.dataset.skipMoving = 'true';
  script.addEventListener('load', () => {
    waitForWidget(script);
  });
  script.addEventListener('error', failTicketLoader);
  loaderScript = script;
  const button = document.createElement('button');
  button.type = 'button';
  button.hidden = true;
  button.dataset.mytpuTicketButton = 'true';
  serviceButton = button;
  const container = document.createElement('div');
  container.id = 'mytpu-b24-ticket-form';
  // Контейнер не прячем: виджет Bitrix24 иначе не находит цель для IntersectionObserver.
  container.append(script, button);
  document.body.append(container);
  loaderContainer = container;
}

/** Открыть форму ТПУ с данными пользователя и черновиком: клик по служебной кнопке. */
export function openTicketForm(user: TicketUser, draft: TicketDraft, options: OpenTicketOptions = {}): void {
  currentFields = ticketFields(user, draft);
  pendingError = options.onError ?? null;
  ensureTicketLoader();
  if (widgetReady) {
    pendingError = null;
    serviceButton?.click();
    return;
  }
  // Виджет вешает обработчик клика только после загрузки app.bundle.js: ждём data-b24-loaded, а не load лоадера.
  pendingOpen = () => {
    serviceButton?.click();
  };
}
