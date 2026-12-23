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

/** Применить поля к показанной форме: пустое значение удаляем из свойств (инструкция ТПУ). */
export function applyTicketFields(form: TicketForm, fields: TicketField[]): void {
  for (const field of fields) {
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
  document.addEventListener('b24:form:show', (event: Event) => {
    const form = (event as CustomEvent).detail as TicketForm | undefined;
    if (form) onFormShow(form);
  });
}

let loaderScript: HTMLScriptElement | null = null;
let serviceButton: HTMLButtonElement | null = null;
let loaderContainer: HTMLDivElement | null = null;
let loaderReady = false;
let pendingOpen: (() => void) | null = null;
let pendingError: ((message: string) => void) | null = null;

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
    loaderReady = true;
    pendingError = null;
    const open = pendingOpen;
    pendingOpen = null;
    open?.();
  });
  script.addEventListener('error', () => {
    const onError = pendingError;
    loaderContainer?.remove();
    loaderContainer = null;
    loaderScript = null;
    serviceButton = null;
    loaderReady = false;
    pendingOpen = null;
    pendingError = null;
    currentFields = [];
    onError?.(B24_LOAD_ERROR);
  });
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
  if (loaderReady) {
    pendingError = null;
    serviceButton?.click();
    return;
  }
  // Лоадер грузится асинхронно и вешает обработчик клика только после загрузки: ждём load, а не setTimeout 0.
  pendingOpen = () => {
    serviceButton?.click();
  };
}
