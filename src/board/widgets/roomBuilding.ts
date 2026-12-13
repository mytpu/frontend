import { TIMETABLE } from '@/api/mock/timetable';
import { buildingIdOfNumber } from '@/map/buildings';

/* Демо-расписание знает корпус каждой аудитории, а учебные данные из шлюза — только номер.
   Добираем корпус по демо-данным, поэтому зовём это только при source === 'mock'. */
const DEMO = new Map(TIMETABLE.flat().map((pair) => [pair.room, pair.building] as const));

export function demoBuildingOfRoom(room: string): string | null {
  const number = DEMO.get(room);
  return number ? buildingIdOfNumber(number) : null;
}
