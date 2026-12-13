/* Каталог объектов кампуса. Имена взяты из узлов модели campus.glb, адреса — со страниц ТПУ
   (wiki.tpu.ru и tpu.ru/sveden): адрес показываем только там, где он подтверждён. */

export type BuildingKind = 'study' | 'dorm' | 'infra';

export interface Building {
  id: string;
  title: string;
  kind: BuildingKind;
  address?: string;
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
  bldg_cyber: 'Кибер',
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
  return { id, title: titleOf(id, kind), kind, ...(address ? { address } : {}) };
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

/** Номер корпуса из пары («10») превращается в узел модели («bldg_10»). */
export function buildingIdOfNumber(number: string): string | null {
  const id = `bldg_${number.trim().toLowerCase().replace('а', 'a').replace('б', 'b').replace('в', 'v')}`;
  return BY_ID.has(id) ? id : null;
}

/** «403» → 4-й этаж. Буквенные аудитории этажа не называют. */
export function floorOf(room: string): number | null {
  const match = /^(\d)\d{2,3}$/.exec(room.trim());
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
  if (!from?.address || !to?.address) return null;

  const a = encodeURIComponent(`${CITY}${from.address}`);
  const b = encodeURIComponent(`${CITY}${to.address}`);
  return `https://yandex.ru/maps/?rtext=${a}~${b}&rtt=pd`;
}
