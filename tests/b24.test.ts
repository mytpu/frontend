import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  B24_APP_ID,
  B24_FIELDS,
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

function fakeForm(id: string | number, props: Record<string, string> = {}) {
  const properties = { ...props };
  const form: TicketForm = {
    identification: { id },
    getProperties: () => properties,
    setProperty: (key, value) => {
      properties[key] = value;
    },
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
  const form = fakeForm(15);
  applyTicketFields(form, fields);
  assert.equal(form.getProperties?.()[B24_FIELDS.subject], 'Тема');
  assert.equal(form.getProperties?.()[B24_FIELDS.appId], 'mytpu');

  const other = fakeForm(14);
  onFormShow(other);
  assert.equal(other.getProperties?.()[B24_FIELDS.corpLogin], undefined);
});

test('пустое свойство удаляется из формы', () => {
  const form = fakeForm(15, { [B24_FIELDS.phone]: 'old', [B24_FIELDS.corpLogin]: 'old' });
  applyTicketFields(form, [{ key: B24_FIELDS.phone, value: '' }]);
  assert.equal(form.getProperties?.()[B24_FIELDS.phone], undefined);
  assert.equal(form.getProperties?.()[B24_FIELDS.corpLogin], 'old');
});

test('после показа формы поля пользователя и черновик очищаются из памяти', () => {
  type ShowHandler = (event: { detail: TicketForm }) => void;
  let show: ShowHandler | undefined;
  let clicks = 0;
  const fakeDocument = {
    addEventListener: (name: string, handler: ShowHandler) => {
      if (name === 'b24:form:show') show = handler;
    },
    createElement: (tag: string) => {
      const element: Record<string, unknown> = {
        dataset: {},
        append: () => {},
        remove: () => {},
        addEventListener: () => {},
      };
      if (tag === 'button') element.click = () => { clicks += 1; };
      return element;
    },
    body: { append: () => {} },
  };
  const globals = globalThis as { window?: unknown; document?: unknown };
  globals.window = { setTimeout: (fn: () => void) => { fn(); return 0; } };
  globals.document = fakeDocument;
  try {
    openTicketForm(user, { subject: 'Тема', description: 'Черновик' });
    assert.equal(clicks, 1);

    const form = fakeForm(15);
    show?.({ detail: form });
    assert.equal(form.getProperties?.()[B24_FIELDS.corpLogin], 'student42');
    assert.equal(form.getProperties?.()[B24_FIELDS.subject], 'Тема');

    const next = fakeForm(15);
    show?.({ detail: next });
    assert.equal(next.getProperties?.()[B24_FIELDS.corpLogin], undefined);
    assert.equal(next.getProperties?.()[B24_FIELDS.subject], undefined);
  } finally {
    delete globals.window;
    delete globals.document;
  }
});
