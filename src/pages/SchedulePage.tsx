import { useSearchParams } from 'react-router-dom';

import { Icon } from '@/shared/ui/Icon';
import { PageHeader } from '@/shared/ui/PageHeader';

import { AcademicDemo } from './AcademicDemo';
import { ScheduleCalendarEntry } from './ScheduleCalendar';
import { ScheduleSearch } from './ScheduleSearch';

import './schedule.css';

export function SchedulePage() {
  const [params] = useSearchParams();
  const academic = params.get('academic');
  const initial = academic === 'grades' || academic === 'attendance' ? academic : 'schedule';
  return (
    <>
      <PageHeader title="Расписание">
        <a className="btn btn--outline" href="https://rasp.tpu.ru" target="_blank" rel="noreferrer">
          rasp.tpu.ru <Icon name="external" size={15} />
        </a>
      </PageHeader>
      <AcademicDemo key={initial} initial={initial} />
      <ScheduleCalendarEntry />
      <ScheduleSearch />
    </>
  );
}
