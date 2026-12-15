import assert from 'node:assert/strict';
import { test } from 'node:test';

import { calendarUrl } from '../src/api/schedule.ts';
import { buildingIdFromRoom, floorOf } from '../src/map/buildings.ts';

test('по строке аудитории распознаётся корпус 3D-карты и этаж', () => {
  assert.equal(buildingIdFromRoom('208-10'), 'bldg_10');
  assert.equal(buildingIdFromRoom('104-16а'), 'bldg_16a');
  assert.equal(buildingIdFromRoom('204-ГК'), 'bldg_main');
  assert.equal(buildingIdFromRoom('ауд. 312 (19 корп.)'), 'bldg_19');
  assert.equal(buildingIdFromRoom('спортзал'), 'bldg_sport');
  assert.equal(buildingIdFromRoom('302-НТБ'), 'bldg_ntb');
  assert.equal(buildingIdFromRoom('Общежитие 18а'), 'dorm_18a');
  assert.equal(buildingIdFromRoom('403'), null);
  assert.equal(buildingIdFromRoom('А-2'), null);
  assert.equal(buildingIdFromRoom('Онлайн'), null);
  assert.equal(floorOf('208-10'), 2);
  assert.equal(floorOf('403'), 4);
});

test('открывается только HTTPS-календарь без учётных данных на сайте ТПУ', () => {
  const calendar = 'https://rasp.tpu.ru/redirect/kalendar.html?hash=demo';
  assert.equal(calendarUrl(calendar), calendar);
  for (const url of [
    'http://rasp.tpu.ru',
    'https://rasp.tpu.ru.example',
    'https://rasp.tpu.ru:8080',
    'https://example.org@rasp.tpu.ru',
    'https://rasp.tpu.ru@example.org',
    'blob:https://rasp.tpu.ru/demo',
    'javascript:alert(1)',
    '/schedule',
  ]) {
    assert.equal(calendarUrl(url), undefined, url);
  }
});
