import assert from 'node:assert/strict';
import { test } from 'node:test';

import { calendarUrl } from '../src/api/schedule.ts';
import {
  buildingIdFromRoom,
  buildingIdOfNumber,
  floorOf,
  routeBetween,
  twoGisRouteBetween,
} from '../src/map/buildings.ts';
import {
  academicToAgenda,
  gapBetweenGroups,
  groupSchedule,
  mondayIso,
  monthGrid,
  pairNumberFor,
  weekOffsetOf,
  weekMondayIso,
  weekSlideDirection,
  weekdayIndexOf,
} from '../src/pages/scheduleAgenda.ts';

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
  assert.equal(weekMondayIso(0, new Date(2026, 11, 15)), '2026-12-14');
  assert.equal(weekMondayIso(1, new Date(2026, 11, 15)), '2026-12-21');
  assert.equal(weekMondayIso(-1, new Date(2026, 11, 15)), '2026-12-07');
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
  assert.equal(buildingIdOfNumber('bldg_cyber'), 'bldg_cyber');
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

test('пары в одно время собираются в сдвоенный слот, а перемена не уходит в минус', () => {
  const pairs = [
    { id: 'p1', start: '12:40', end: '14:15', subject: 'Программирование', room: '105' },
    { id: 'p2', start: '12:40', end: '14:15', subject: 'Математика', room: '536' },
    { id: 'p3', start: '14:35', end: '16:10', subject: 'Физика', room: '117А' },
  ];
  const groups = groupSchedule(pairs);

  assert.equal(groups.length, 2);
  assert.equal(groups[0]?.number, 3);
  assert.deepEqual(groups[0]?.pairs.map((pair) => pair.id), ['p1', 'p2']);
  assert.equal(pairNumberFor('14:35'), 4);
  assert.equal(pairNumberFor('14:30'), null);
  assert.deepEqual(gapBetweenGroups(groups[0]!, groups[1]!), { kind: 'break', minutes: 20 });

  const overlapping = groupSchedule([
    { id: 'a', start: '10:25', end: '12:00', subject: 'Физика', room: '1' },
    { id: 'b', start: '11:30', end: '13:05', subject: 'Химия', room: '2' },
  ]);
  assert.equal(gapBetweenGroups(overlapping[0]!, overlapping[1]!), null);
});

test('пропущенные номера пар показываются как окно, а не как перемена', () => {
  const groups = groupSchedule([
    { id: 'p1', start: '08:30', end: '10:05', subject: 'Физика', room: '1' },
    { id: 'p2', start: '12:40', end: '14:15', subject: 'Математика', room: '2' },
  ]);
  assert.deepEqual(gapBetweenGroups(groups[0]!, groups[1]!), {
    kind: 'window',
    numbers: [2],
    minutes: 155,
  });
});

test('пара со сдвинутым временем получает номер ближайшей пары, а не остаётся без номера', () => {
  const groups = groupSchedule([
    { id: 'p4', start: '14:35', end: '16:10', subject: 'Физика', room: '1' },
    { id: 'p5', start: '16:10', end: '17:45', subject: 'Физкультура', room: '' },
  ]);

  assert.equal(groups[0]?.number, 4);
  assert.equal(groups[1]?.number, 5);
  assert.equal(pairNumberFor('16:10'), null);
  assert.equal(groups[0] && groups[1] ? gapBetweenGroups(groups[0], groups[1]) : 'groups', null);
});

test('выбранный день недели и направление листания переживают смену недель', () => {
  const now = new Date(2026, 11, 18, 12, 0);

  assert.equal(weekdayIndexOf('2026-12-14'), 0);
  assert.equal(weekdayIndexOf('2026-12-18'), 4);
  assert.equal(weekdayIndexOf('2026-12-20'), 6);
  assert.equal(weekOffsetOf('2026-12-14', now), 0);
  assert.equal(weekOffsetOf('2026-12-21', now), 1);
  assert.equal(weekOffsetOf('2026-12-13', now), -1);
  assert.equal(weekOffsetOf('2027-01-04', now), 3);

  assert.equal(weekSlideDirection(null, 1), null);
  assert.equal(weekSlideDirection(0, 0), null);
  assert.equal(weekSlideDirection(0, 1), 'forward');
  assert.equal(weekSlideDirection(1, 0), 'backward');
  assert.equal(weekSlideDirection(0, 2), 'forward');
});

test('маршруты между корпусами строятся для Яндекса и 2ГИС по координатам', () => {
  const yandex = routeBetween('bldg_main', 'bldg_cyber');
  assert.equal(yandex, 'https://yandex.ru/maps/?rtext=56.465203%2C84.949876~56.462568%2C84.955096&rtt=pd');
  assert.equal(
    twoGisRouteBetween('bldg_main', 'bldg_cyber'),
    'https://2gis.ru/tomsk/directions/points/84.949876,56.465203%7C84.955096,56.462568',
  );
  assert.equal(twoGisRouteBetween('bldg_main', null), null);
});
