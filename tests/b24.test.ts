import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  B24_APP_ID,
  B24_FIELDS,
  B24_LOAD_ERROR,
  applyTicketFields,
  onFormShow,
  openTicketForm,
  ticketDraftFields,
  ticketFields,
  ticketUserFields,
  type TicketForm,
  type TicketUser,
} from '../src/support/b24.ts';

const user: TicketUser = { id: '123456', email: 'student@example.test', login: 'student42' };

function fakeForm(
  id: string | number,
  props: Record<string, string> = {},
  fieldValues: Record<string, string> = {},
) {
  const properties = { ...props };
  const controls = Object.fromEntries(
    [B24_FIELDS.subject, B24_FIELDS.text].map((name) => [
      name,
      {
        name,
        value: () => fieldValues[name] ?? '',
        setValues: (values: string[]) => {
          fieldValues[name] = values[0] ?? '';
        },
      },
    ]),
  );
  const form: TicketForm = {
    identification: { id },
    getProperties: () => properties,
    setProperty: (key, value) => {
      properties[key] = value;
    },
    getFields: () => Object.values(controls),
  };
  return form;
}

test('скрытые параметры пользователя: все пять полей, app_id — константа mytpu', () => {
  assert.deepEqual(ticketUserFields(user), [
    { key: B24_FIELDS.corpLogin, value: 'student42' },
    { key: B24_FIELDS.sotrudnikId, value: '123456' },
    { key: B24_FIELDS.corpEmail, value: 'student@example.test' },
    { key: B24_FIELDS.appId, value: B24_APP_ID },
  ]);
  assert.equal(B24_APP_ID, 'mytpu');
});

test('пустые значения не передаём', () => {
  const fields = ticketUserFields({ id: '1', email: '', login: '' });
  assert.deepEqual(fields.map((field) => field.key), [B24_FIELDS.sotrudnikId, B24_FIELDS.appId]);
  assert.deepEqual(ticketDraftFields({ subject: '  ', description: '' }), []);
});

test('видимые поля: тема и текст заявки', () => {
  assert.deepEqual(ticketDraftFields({ subject: ' Тема ', description: 'Текст\nстрока' }), [
    { key: B24_FIELDS.subject, value: 'Тема' },
    { key: B24_FIELDS.text, value: 'Текст\nстрока' },
  ]);
});

test('обработчик показа подставляет поля только у формы 15', () => {
  const fields = ticketFields(user, { subject: 'Тема', description: 'Текст' });
  const values: Record<string, string> = {};
  const form = fakeForm(15, {}, values);
  applyTicketFields(form, fields);
  assert.equal(values[B24_FIELDS.subject], 'Тема');
  assert.equal(values[B24_FIELDS.text], 'Текст');
  assert.equal(form.getProperties?.()[B24_FIELDS.appId], 'mytpu');
  assert.equal(form.getProperties?.()[B24_FIELDS.corpLogin], 'student42');
  assert.equal(form.getProperties?.()[B24_FIELDS.subject], undefined);

  const otherValues: Record<string, string> = {};
  const other = fakeForm(14, {}, otherValues);
  onFormShow(other);
  assert.equal(other.getProperties?.()[B24_FIELDS.corpLogin], undefined);
  assert.equal(otherValues[B24_FIELDS.subject], undefined);
});

test('пустое свойство удаляется из формы', () => {
  const form = fakeForm(15, { [B24_FIELDS.phone]: 'old', [B24_FIELDS.corpLogin]: 'old' });
  applyTicketFields(form, [{ key: B24_FIELDS.phone, value: '' }]);
  assert.equal(form.getProperties?.()[B24_FIELDS.phone], undefined);
  assert.equal(form.getProperties?.()[B24_FIELDS.corpLogin], 'old');
});

test('загрузка формы: ошибка сообщается, клик после load, поля очищаются после показа', () => {
  type ShowHandler = (event: { detail: { object: TicketForm; type: string; data: Record<string, never> } }) => void;
  let show: ShowHandler | undefined;
  let clicks = 0;
  const scripts: { listeners: Record<string, () => void>; attributes: Record<string, string> }[] = [];
  const fakeDocument = {
    createElement: (tag: string) => {
      const element: Record<string, unknown> = {
        dataset: {},
        listeners: {},
        attributes: {},
        append: () => {},
        remove: () => {},
        addEventListener: (name: string, handler: () => void) => {
          (element.listeners as Record<string, () => void>)[name] = handler;
        },
        hasAttribute: (name: string) => name in (element.attributes as Record<string, string>),
      };
      if (tag === 'button') element.click = () => { clicks += 1; };
      if (tag === 'script') {
        scripts.push(element as unknown as { listeners: Record<string, () => void>; attributes: Record<string, string> });
      }
      return element;
    },
    body: { append: () => {} },
  };
  const globals = globalThis as { window?: unknown; document?: unknown };
  const timers: (() => void)[] = [];
  globals.window = {
    setTimeout: (fn: () => void) => {
      timers.push(fn);
      return timers.length;
    },
    addEventListener: (name: string, handler: ShowHandler) => {
      if (name === 'b24:form:show') show = handler;
    },
  };
  globals.document = fakeDocument;
  try {
    const errors: string[] = [];
    openTicketForm(user, { subject: 'Тема', description: 'Черновик' }, { onError: (message) => errors.push(message) });
    assert.equal(clicks, 0);
    scripts[0].listeners.error();
    assert.deepEqual(errors, [B24_LOAD_ERROR]);
    assert.equal(clicks, 0);

    openTicketForm(user, { subject: 'Тема', description: 'Черновик' }, { onError: (message) => errors.push(message) });
    assert.equal(clicks, 0);
    scripts[1].listeners.load();
    assert.equal(clicks, 0);
    scripts[1].attributes['data-b24-loaded'] = 'true';
    while (timers.length > 0) timers.shift()?.();
    assert.equal(clicks, 1);

    const values: Record<string, string> = {};
    const form = fakeForm(15, {}, values);
    show?.({ detail: { object: form, type: 'show', data: {} } });
    assert.equal(form.getProperties?.()[B24_FIELDS.corpLogin], 'student42');
    assert.equal(form.getProperties?.()[B24_FIELDS.appId], 'mytpu');
    assert.equal(values[B24_FIELDS.subject], 'Тема');
    assert.equal(values[B24_FIELDS.text], 'Черновик');

    const nextValues: Record<string, string> = {};
    const next = fakeForm(15, {}, nextValues);
    show?.({ detail: { object: next, type: 'show', data: {} } });
    assert.equal(next.getProperties?.()[B24_FIELDS.corpLogin], undefined);
    assert.equal(nextValues[B24_FIELDS.subject], undefined);
    assert.equal(nextValues[B24_FIELDS.text], undefined);
  } finally {
    delete globals.window;
    delete globals.document;
  }
});
