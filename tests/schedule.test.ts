import assert from 'node:assert/strict';
import { test } from 'node:test';

import { calendarUrl } from '../src/api/schedule.ts';
import { buildingIdFromRoom, buildingIdOfNumber, floorOf } from '../src/map/buildings.ts';
import { academicToAgenda, mondayIso, monthGrid } from '../src/pages/scheduleAgenda.ts';

test('учебные пары распределяются по дням недели и сдвигаются по offset недель', () => {
  const items = [
    { dayOfWeek: 'WEDNESDAY', start: '12:40', end: '14:15', subject: 'Физика', room: '201/3', building: '10' },
    { dayOfWeek: 'MONDAY', start: '10:25', end: '12:00', subject: 'Математика', room: '210', building: 'ГК' },
    {
      dayOfWeek: 'MONDAY',
      start: '08:30',
      end: '10:05',
      subject: 'Английский',
      room: '201/3',
      building: '10',
      kind: 'практика',
      teacher: 'Ануфриева Т. Н.',
    },
  ];
  const agenda = academicToAgenda(items, 0, new Date(2026, 11, 15, 11, 0));

  assert.equal(agenda.weekLabel, '14–20 декабря');
  assert.equal(agenda.days.length, 7);
  assert.equal(agenda.days[1]?.isToday, true);
  assert.deepEqual(
    agenda.days[0]?.pairs.map((pair) => pair.subject),
    ['Английский', 'Математика'],
  );
  assert.equal(agenda.days[0]?.pairs[0]?.kind, 'практика');
  assert.equal(agenda.days[0]?.pairs[0]?.teacher, 'Ануфриева Т. Н.');
  assert.equal(agenda.days[0]?.pairs[0]?.building, '10');
  assert.equal(agenda.days[2]?.pairs[0]?.room, '201/3');

  const nextWeek = academicToAgenda(items, 1, new Date(2026, 11, 15, 11, 0));
  assert.equal(nextWeek.weekLabel, '21–27 декабря');
  assert.equal(nextWeek.days.some((day) => day.isToday), false);

  const grid = monthGrid(2026, 11);
  assert.equal(grid.length, 42);
  assert.equal(grid[0]?.iso, '2026-11-30');
  assert.equal(mondayIso('2026-12-15'), '2026-12-14');
});

test('по строке аудитории и коду корпуса распознаётся 3D-объект и этаж', () => {
  assert.equal(buildingIdFromRoom('208-10'), 'bldg_10');
  assert.equal(buildingIdFromRoom('104-16а'), 'bldg_16a');
  assert.equal(buildingIdFromRoom('204-ГК'), 'bldg_main');
  assert.equal(buildingIdFromRoom('ауд. 312 (19 корп.)'), 'bldg_19');
  assert.equal(buildingIdFromRoom('спортзал'), 'bldg_sport');
  assert.equal(buildingIdFromRoom('302-НТБ'), 'bldg_ntb');
  assert.equal(buildingIdFromRoom('Общежитие 18а'), 'dorm_18a');
  assert.equal(buildingIdFromRoom('201/3'), null);
  assert.equal(buildingIdFromRoom('403'), null);
  assert.equal(buildingIdFromRoom('А-2'), null);
  assert.equal(buildingIdFromRoom('Онлайн'), null);
  assert.equal(buildingIdOfNumber('10'), 'bldg_10');
  assert.equal(buildingIdOfNumber('к. 10'), 'bldg_10');
  assert.equal(buildingIdOfNumber('8 корпус'), 'bldg_8');
  assert.equal(buildingIdOfNumber('16-а'), 'bldg_16a');
  assert.equal(buildingIdOfNumber('16 А'), 'bldg_16a');
  assert.equal(buildingIdOfNumber('Главный'), 'bldg_main');
  assert.equal(buildingIdOfNumber('ГК'), 'bldg_main');
  assert.equal(buildingIdOfNumber('КЦ'), 'bldg_cyber');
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
