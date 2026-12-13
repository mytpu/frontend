/* Каталог объектов кампуса. Имена взяты из узлов модели campus.glb, ничего сверх них не выдумываем:
   номер корпуса и тип видны, точный адрес появится вместе с API кампуса. */

export type BuildingKind = 'study' | 'dorm' | 'infra';

export interface Building {
  id: string;
  title: string;
  kind: BuildingKind;
}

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
  return { id, title: titleOf(id, kind), kind };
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
