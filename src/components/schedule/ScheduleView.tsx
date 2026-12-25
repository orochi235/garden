import { useMemo, useState } from 'react';
import { CalendarView } from './calendar/CalendarView';
import { ListView } from './ListView';
import { ScheduleNotes } from './ScheduleNotes';
import { type ScheduleTab, ScheduleTabs } from './ScheduleTabs';
import styles from './ScheduleView.module.css';
import { usePlacedSchedule } from './usePlacedSchedule';

export interface SchedulePlantInput {
  id: string;
  cultivarId: string;
  label?: string;
}

export interface ScheduleViewProps {
  plants: SchedulePlantInput[];
  defaultTab?: ScheduleTab;
}

export function ScheduleView({ plants, defaultTab = 'list' }: ScheduleViewProps) {
  const [tab, setTab] = useState<ScheduleTab>(defaultTab);
  const { schedule, skipped, needsFrostDates, year } = usePlacedSchedule(plants);
  const plantsById = useMemo(() => new Map(plants.map((p) => [p.id, p])), [plants]);

  if (plants.length === 0) {
    return (
      <div className={styles.root}>
        <div className={styles.empty}>No plants to schedule.</div>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      {schedule.actions.length > 0 && (
        <>
          <ScheduleTabs active={tab} onChange={setTab} />
          {tab === 'list' ? (
            <ListView schedule={schedule} plantsById={plantsById} planYear={year} />
          ) : (
            <CalendarView key={year} schedule={schedule} plantsById={plantsById} planYear={year} />
          )}
        </>
      )}
      <ScheduleNotes needsFrostDates={needsFrostDates} skipped={skipped} />
    </div>
  );
}
