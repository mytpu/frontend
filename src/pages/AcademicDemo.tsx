import { useState } from 'react';
import { Link } from 'react-router-dom';

import { academicDayLabel, type AcademicData, type AcademicResource } from '@/api/academic';
import { useAcademic } from '@/api/useAcademic';
import { demoBuildingOfRoom } from '@/board/widgets/roomBuilding';
import { buildingById, buildingHref, buildingIdFromRoom, buildingIdOfNumber } from '@/map/buildings';
import { Card, Chip, ErrorBlock } from '@/shared/ui/Card';

import './schedule-switch.css';

const sections: Record<AcademicResource, string> = {
  schedule: 'Расписание',
  attendance: 'Посещаемость',
  grades: 'Оценки',
};

export function AcademicDemo({
  initial = 'schedule',
  hideSchedule = false,
}: {
  initial?: AcademicResource;
  hideSchedule?: boolean;
}) {
  const visibleSections = (Object.keys(sections) as AcademicResource[]).filter(
    (value) => !(hideSchedule && value === 'schedule'),
  );
  const startResource = hideSchedule && initial === 'schedule' ? 'attendance' : initial;
  const [{ resource, visit }, setSection] = useState({ resource: startResource, visit: 0 });
  const { state, reload } = useAcademic(resource, visit);
  if (state.status === 'absent') return null;

  return <Card title="Личные учебные данные"
    badge={state.status === 'ready' && state.data.source === 'mock'
      ? <Chip tone="demo">Демонстрационные данные</Chip> : undefined}>
    <div className="agenda">
      <div className="segment" role="group" aria-label="Учебные разделы">
        {visibleSections.map((value) =>
          <button key={value} type="button" className="segment__item" aria-pressed={resource === value}
            onClick={() => setSection((active) => active.resource === value
              ? active
              : { resource: value, visit: active.visit + 1 })}>{sections[value]}</button>,
        )}
      </div>
      {state.status === 'loading' ? <p role="status" className="agenda__empty">Загружаем данные…</p> : null}
      {state.status === 'error' ? <ErrorBlock compact message={state.message}
        onRetry={state.canRetry ? reload : undefined} /> : null}
      {state.status === 'ready' && state.data.resource === resource ? <AcademicRows data={state.data} /> : null}
    </div>
  </Card>;
}

function AcademicRows({ data }: { data: AcademicData }) {
  if (!data.items.length) return <p className="agenda__empty">Записей пока нет</p>;

  if (data.resource === 'schedule') {
    return <ol className="agenda__list">{data.items.map((lesson, index) => {
      const buildingId =
        buildingIdOfNumber(lesson.building) ??
        buildingIdFromRoom(lesson.room) ??
        (data.source === 'mock' ? demoBuildingOfRoom(lesson.room) : null);
      const building = buildingById(buildingId);
      const mapHref = buildingId
        ? buildingHref(buildingId, lesson.room)
        : `/map?room=${encodeURIComponent(lesson.room)}`;
      return (
        <li className="agenda__pair" key={`${lesson.dayOfWeek}:${lesson.start}:${index}`}>
          <span className="agenda__time">{lesson.start} – {lesson.end}</span>
          <span className="agenda__body">
            <span className="agenda__subject">{lesson.subject}</span>
            <span className="agenda__meta">
              {academicDayLabel(lesson.dayOfWeek)}
              {lesson.kind ? ` · ${lesson.kind}` : ''}
              {lesson.room ? (
                <>
                  {' · ауд. '}
                  <Link className="agenda__link" to={mapHref}>
                    {lesson.room}
                    {building ? ` (${building.title})` : lesson.building ? ` (${lesson.building})` : ''}
                  </Link>
                </>
              ) : null}
              {lesson.teacher ? ` · ${lesson.teacher}` : ''}
            </span>
          </span>
        </li>
      );
    })}</ol>;
  }

  const rows = data.resource === 'grades'
    ? data.items.map((row) => ({ subject: row.subject, detail: `${row.score} / ${row.maxScore}` }))
    : data.items.map((row) => ({ subject: row.subject, detail: [
      row.date, row.status === 'present' ? 'Присутствие' : row.status === 'absent' ? 'Отсутствие' : null,
    ].filter(Boolean).join(' · ') }));
  return <ul className="agenda__list">{rows.map((row, index) =>
    <li className="agenda__pair" key={`${row.subject}:${index}`}>
      <span className="agenda__meta">{row.detail}</span>
      <span className="agenda__subject">{row.subject}</span>
    </li>,
  )}</ul>;
}
