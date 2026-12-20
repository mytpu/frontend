import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardUrl, logoutUrl } from '../src/shared/navigation.ts';

test('карточки принимают ссылки только соответствующих сервисов ТПУ', () => {
  assert.equal(cardUrl('https://rasp.tpu.ru/redirect/kalendar.html', 'schedule'), 'https://rasp.tpu.ru/redirect/kalendar.html');
  assert.equal(cardUrl('https://devdocs.tpu.ru/a', 'document'), 'https://devdocs.tpu.ru/a');
  assert.equal(cardUrl('https://devdocs.tpu.ru/a', 'schedule'), null);
  assert.equal(cardUrl('https://tpu.ru.example.test/a', 'document'), null);
  assert.equal(cardUrl('https://user@devdocs.tpu.ru/a', 'document'), null);
  assert.equal(cardUrl('data:text/plain,document', 'document'), null);
});

test('выход разрешает только свой origin и точный endpoint OAuth ТПУ', () => {
  const origin = 'https://mytpu.example.test';
  const provider = 'https://oauth.tpu.ru/auth/logout?redirect=https%3A%2F%2Fmytpu.example.test';
  assert.equal(logoutUrl(provider, origin), provider);
  assert.equal(logoutUrl(`${origin}/`, origin), `${origin}/`);
  assert.equal(logoutUrl('http://localhost:5173/', 'http://localhost:5173'), 'http://localhost:5173/');
  assert.equal(logoutUrl('https://oauth.tpu.ru/other', origin), '/');
  assert.equal(logoutUrl('https://oauth.tpu.ru/auth/logout?redirect=https://login.example.test/', origin), '/');
  assert.equal(logoutUrl(`${provider}&redirect=${encodeURIComponent(origin)}`, origin), '/');
  assert.equal(logoutUrl('https://login.example.test/', origin), '/');
});
