/* Каталог объектов кампуса. Имена взяты из узлов модели campus.glb, адреса — со страниц ТПУ
   (wiki.tpu.ru и tpu.ru/sveden): адрес показываем только там, где он подтверждён. */

export type BuildingKind = 'study' | 'dorm' | 'infra';

export interface Building {
  id: string;
  title: string;
  kind: BuildingKind;
  address?: string;
  /** [широта, долгота] центра корпуса: по ним строятся переходы в Яндекс Картах и 2ГИС. */
  coords?: readonly [number, number];
}

const CITY = 'Томск, ';

/* Адреса из перечня объектов ТПУ (tpu.ru/education/ovz/ovzobjects). Где перечень
   не разделяет строения, адрес не ставим, чтобы не угадывать дом. */
const ADDRESS: Record<string, string> = {
  bldg_main: 'пр. Ленина, 30',
  bldg_1: 'ул. Советская, 73',
  bldg_2: 'пр. Ленина, 43а',
  bldg_3: 'пр. Ленина, 43',
  bldg_4: 'пр. Ленина, 30а',
  bldg_5: 'пр. Ленина, 30, стр. 1',
  bldg_6: 'ул. Усова, 9в',
  bldg_7: 'ул. Усова, 7, стр. 6',
  bldg_8: 'ул. Усова, 7',
  bldg_9: 'ул. Аркадия Иванова, 4',
  bldg_10: 'пр. Ленина, 2',
  bldg_11: 'пр. Ленина, 2, стр. 4',
  bldg_15: 'пр. Ленина, 2, стр. 1',
  bldg_18: 'ул. Савиных, 7',
  bldg_19: 'ул. Советская, 73, стр. 1',
  bldg_20: 'пр. Ленина, 2, стр. 5',
  bldg_21: 'ул. Пирогова, 10б',
  bldg_ntb: 'ул. Белинского, 53а',
  bldg_cyber: 'ул. Советская, 84/3',
  bldg_sport: 'ул. Карпова, 4',
  bldg_sbi: 'ул. Белинского, 51',
  bldg_sanatorium: 'ул. Усова, 13',
  dorm_1: 'пр. Ленина, 45',
  dorm_2: 'пр. Кирова, 4',
  dorm_5: 'ул. Пирогова, 18',
  dorm_6: 'ул. Пирогова, 18а',
  dorm_7: 'ул. Усова, 13а',
  dorm_10: 'ул. Вершинина, 31',
  dorm_11: 'ул. Вершинина, 33',
  dorm_12: 'ул. Вершинина, 37',
  dorm_13: 'ул. Вершинина, 39',
  dorm_14: 'ул. Вершинина, 39а',
  dorm_15: 'ул. Аркадия Иванова, 8',
  dorm_16: 'ул. Вершинина, 46',
  dorm_17: 'ул. Вершинина, 48',
};

/* Координаты получены привязкой плана campus.glb к геокодированным адресам ТПУ
   (OpenStreetMap/Nominatim): средняя ошибка около 30 м, максимум 60 м. */
const COORDS: Record<string, readonly [number, number]> = {
  bldg_1: [56.465678, 84.952907],
  bldg_2: [56.465374, 84.951949],
  bldg_3: [56.464551, 84.952027],
  bldg_4: [56.464476, 84.949932],
  bldg_5: [56.464753, 84.94871],
  bldg_6: [56.464053, 84.956324],
  bldg_7: [56.463398, 84.956285],
  bldg_8: [56.463277, 84.95501],
  bldg_9: [56.462104, 84.947629],
  bldg_10: [56.456023, 84.950191],
  bldg_11: [56.455936, 84.94746],
  bldg_15: [56.456228, 84.948954],
  bldg_16a: [56.461354, 84.944774],
  bldg_16b: [56.461333, 84.943377],
  bldg_16v: [56.461338, 84.944293],
  bldg_18: [56.45689, 84.947409],
  bldg_19: [56.464667, 84.952921],
  bldg_20: [56.456879, 84.948872],
  bldg_21: [56.462046, 84.956091],
  bldg_cyber: [56.462568, 84.955096],
  bldg_main: [56.465203, 84.949876],
  bldg_mkc: [56.463361, 84.96025],
  bldg_ntb: [56.462552, 84.956705],
  bldg_pool: [56.45689, 84.94618],
  bldg_sanatorium: [56.463689, 84.959252],
  bldg_sbi: [56.463744, 84.956989],
  bldg_science_park: [56.45564, 84.947342],
  bldg_sport: [56.461437, 84.946086],
  bldg_water_inst: [56.463631, 84.954186],
  dorm_1: [56.467215, 84.951561],
  dorm_2: [56.467201, 84.952833],
  dorm_5: [56.461915, 84.961942],
  dorm_6: [56.46223, 84.961029],
  dorm_7: [56.463172, 84.95925],
  dorm_10: [56.462898, 84.962045],
  dorm_11: [56.462148, 84.962],
  dorm_12: [56.460835, 84.962279],
  dorm_13: [56.460021, 84.96226],
  dorm_14: [56.460322, 84.961547],
  dorm_15: [56.461761, 84.945343],
  dorm_16: [56.46059, 84.963333],
  dorm_17: [56.459753, 84.963315],
  dorm_18a: [56.462725, 84.961096],
  dorm_18b: [56.46259, 84.961677],
};

export const KIND_LABEL: Record<BuildingKind, string> = {
  study: 'Учебный корпус',
  dorm: 'Общежитие',
  infra: 'Спорт и инфраструктура',
};

/* Особые здания называем так же, как они подписаны в модели. */
const SPECIAL: Record<string, string> = {
  bldg_main: 'Главный корпус',
  bldg_ntb: 'НТБ',
  bldg_mkc: 'МКЦ',
  bldg_sbi: 'СБИ',
  bldg_cyber: 'Кибернетический центр',
  bldg_pool: 'Бассейн',
  bldg_sport: 'Спорткорпус',
  bldg_sanatorium: 'Санаторий',
  bldg_science_park: 'Научный парк',
  bldg_water_inst: 'Водный институт',
};

const INFRA = new Set(['bldg_mkc', 'bldg_sbi', 'bldg_pool', 'bldg_sport', 'bldg_sanatorium', 'bldg_science_park', 'bldg_water_inst']);

const STUDY_IDS = [
  'bldg_main',
  ...Array.from({ length: 11 }, (_, index) => `bldg_${index + 1}`),
  'bldg_15',
  'bldg_16a',
  'bldg_16b',
  'bldg_16v',
  'bldg_18',
  'bldg_19',
  'bldg_20',
  'bldg_21',
  'bldg_ntb',
  'bldg_cyber',
];

const DORM_IDS = ['dorm_1', 'dorm_2', ...Array.from({ length: 3 }, (_, index) => `dorm_${index + 5}`), ...Array.from({ length: 8 }, (_, index) => `dorm_${index + 10}`), 'dorm_18a', 'dorm_18b'];

const INFRA_IDS = [...INFRA];

/** Буквы-суффиксы в модели латинские, на экране — русские: 16a → 16а. */
const LETTER: Record<string, string> = { a: 'а', b: 'б', v: 'в' };

function titleOf(id: string, kind: BuildingKind): string {
  const special = SPECIAL[id];
  if (special) return special;
  const tail = id.replace(/^bldg_|^dorm_/, '').replace(/([a-z])$/, (letter) => LETTER[letter] ?? letter);
  return kind === 'dorm' ? `Общежитие ${tail}` : `Корпус ${tail}`;
}

function make(id: string, kind: BuildingKind): Building {
  const address = ADDRESS[id];
  const coords = COORDS[id];
  return {
    id,
    title: titleOf(id, kind),
    kind,
    ...(address ? { address } : {}),
    ...(coords ? { coords } : {}),
  };
}

export const BUILDINGS: Building[] = [
  ...STUDY_IDS.map((id) => make(id, 'study')),
  ...DORM_IDS.map((id) => make(id, 'dorm')),
  ...INFRA_IDS.map((id) => make(id, 'infra')),
].sort((a, b) => a.title.localeCompare(b.title, 'ru'));

const BY_ID = new Map(BUILDINGS.map((building) => [building.id, building]));

export function buildingById(id: string | null | undefined): Building | null {
  return id ? BY_ID.get(id) ?? null : null;
}

/** Номер или короткое имя корпуса («10», «10 корпус», «к. 10», «16-а», «ГК», «КЦ») → узел модели. */
export function buildingIdOfNumber(number: string | null | undefined): string | null {
  if (!number) return null;
  const text = number.trim();
  if (!text) return null;
  if (BY_ID.has(text)) return text;

  for (const [pattern, id] of NAMED_ROOMS) {
    if (pattern.test(text) && BY_ID.has(id)) return id;
  }

  const cleaned = text
    .replace(/^(?:уч(?:ебн[а-я.]*)?\s*)?(?:корп(?:ус[аеу]?|\.)?|к\.?)\s*№?\s*/i, '')
    .replace(/\s*(?:уч(?:ебн[а-я.]*)?\s*)?(?:корп(?:ус[аеу]?|\.)?|к\.?)$/i, '')
    .replace(/^№\s*/, '')
    .replace(/(\d)\s*[-–]\s*([абвabv])$/i, '$1$2')
    .replace(/(\d)\s+([абвabv])$/i, '$1$2')
    .trim()
    .toLowerCase()
    .replace('а', 'a')
    .replace('б', 'b')
    .replace('в', 'v');
  const id = `bldg_${cleaned}`;
  return BY_ID.has(id) ? id : null;
}

const NAMED_ROOMS: [RegExp, string][] = [
  [/(?:^|[\s,(\-/])(?:гл(?:авн(?:ый|ом|ого))?\.?(?:\s*корп(?:ус[ае]?|\.)?|\s*к\.?)?|гк)(?=$|[\s,)./])/i, 'bldg_main'],
  [/(?:^|[\s,(\-/])(?:кц|кибер(?:центр[ае]?)?)(?=$|[\s,)./])/i, 'bldg_cyber'],
  [/(?:^|[\s,(\-/])нтб(?=$|[\s,)./])/i, 'bldg_ntb'],
  [/(?:^|[\s,(\-/])мкц(?=$|[\s,)./])/i, 'bldg_mkc'],
  [/(?:^|[\s,(\-/])сби(?=$|[\s,)./])/i, 'bldg_sbi'],
  [/бассейн/i, 'bldg_pool'],
  [/(?:спорт(?:ивн[а-я]*)?\s*(?:корпус|комплекс|зал)|физ(?:культур|ра)|стадион|(?:^|[\s,(\-/])с\s*\/\s*[зк](?=$|[\s,)./]))/i, 'bldg_sport'],
  [/санатори/i, 'bldg_sanatorium'],
  [/научн[а-я.]*\s*парк/i, 'bldg_science_park'],
  [/водн[а-я.]*\s*институт/i, 'bldg_water_inst'],
];

/** Пытается определить корпус 3D-карты по строке аудитории («208-10», «104 (19 корп.)», «спортзал»). */
export function buildingIdFromRoom(room: string | null | undefined): string | null {
  if (!room) return null;
  const text = room.trim();
  if (!text || /онлайн|дистант/i.test(text)) return null;

  for (const [pattern, id] of NAMED_ROOMS) {
    if (pattern.test(text) && BY_ID.has(id)) return id;
  }

  const dormMatch = /(?:общежити[еяю]|общ\.?)\s*№?\s*(\d+[абвabv]?)/i.exec(text);
  if (dormMatch) {
    const dormId = `dorm_${dormMatch[1].toLowerCase().replace('а', 'a').replace('б', 'b').replace('в', 'v')}`;
    if (BY_ID.has(dormId)) return dormId;
  }

  const explicit =
    /(?:(?:уч(?:ебн[а-я.]*)?\s*)?корп(?:ус[аеу]?|\.)?\s*№?\s*(\d+[абвabv]?)|(\d+[абвabv]?)\s*(?:уч(?:ебн[а-я.]*)?\s*)?корп(?:ус[аеу]?|\.)?|\bк\.?\s*(\d+[абвabv]?))/i.exec(
      text,
    );
  if (explicit) {
    const num = explicit[1] ?? explicit[2] ?? explicit[3];
    if (num) {
      const id = buildingIdOfNumber(num);
      if (id) return id;
    }
  }

  /* Дефис в «208-10» отделяет корпус, а дробь в «201/3» — это номер самой аудитории. */
  const compound = /(?:^|[\s,])\d{2,4}[а-яёa-z]?\s*[-–]\s*(\d{1,2}[абвabv]?)(?=$|[\s,)])/i.exec(text);
  if (compound) {
    const id = buildingIdOfNumber(compound[1]);
    if (id) return id;
  }

  const paren = /\((\d{1,2}[абвabv]?)\)/.exec(text);
  if (paren) {
    const id = buildingIdOfNumber(paren[1]);
    if (id) return id;
  }

  return null;
}

/** «403» или «403-10» → 4-й этаж. Буквенные аудитории этажа не называют. */
export function floorOf(room: string): number | null {
  const match = /^(\d)\d{2,3}(?=$|[\s\-/(,])/.exec(room.trim());
  if (!match) return null;
  const floor = Number(match[1]);
  return floor > 0 ? floor : null;
}

export function buildingHref(id: string, room?: string): string {
  const params = new URLSearchParams({ focus: id });
  if (room) params.set('room', room);
  return `/map?${params.toString()}`;
}

export interface MapLinks {
  tgis: string;
  yandex: string;
}

/** Ссылки наружу: 2ГИС открывает карточку адреса, Яндекс Карты сразу строят маршрут.
    Без подтверждённого адреса ищем объект по названию, а не выдумываем улицу. */
export function mapLinks(id: string | null | undefined): MapLinks | null {
  const building = buildingById(id);
  if (!building) return null;

  const target = building.address ? `${CITY}${building.address}` : `${building.title}, ТПУ, Томск`;
  const encoded = encodeURIComponent(target);
  return {
    tgis: `https://2gis.ru/tomsk/search/${encoded}`,
    yandex: building.address
      ? `https://yandex.ru/maps/?rtext=~${encoded}&rtt=pd`
      : `https://yandex.ru/maps/?text=${encoded}`,
  };
}

/** Пеший маршрут между двумя корпусами: нужен только когда оба адреса известны. */
export function routeBetween(fromId: string | null | undefined, toId: string | null | undefined): string | null {
  const from = buildingById(fromId);
  const to = buildingById(toId);
  if (!from || !to) return null;
  if (from.coords && to.coords) {
    const [latA, lonA] = from.coords;
    const [latB, lonB] = to.coords;
    return `https://yandex.ru/maps/?rtext=${latA}%2C${lonA}~${latB}%2C${lonB}&rtt=pd`;
  }
  if (!from.address || !to.address) return null;

  const a = encodeURIComponent(`${CITY}${from.address}`);
  const b = encodeURIComponent(`${CITY}${to.address}`);
  return `https://yandex.ru/maps/?rtext=${a}~${b}&rtt=pd`;
}

/** Пеший маршрут в 2ГИС: ссылка принимает координаты точек «долгота,широта» через «|». */
export function twoGisRouteBetween(fromId: string | null | undefined, toId: string | null | undefined): string | null {
  const from = buildingById(fromId);
  const to = buildingById(toId);
  if (!from?.coords || !to?.coords) return null;
  const [latA, lonA] = from.coords;
  const [latB, lonB] = to.coords;
  return `https://2gis.ru/tomsk/directions/points/${lonA},${latA}%7C${lonB},${latB}`;
}
