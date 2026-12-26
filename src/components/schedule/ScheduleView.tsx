import { useMemo, useState } from 'react';
import { findCultivar } from '../../model/collection';
import { entryFor, type Stage } from '../../model/planLinks';
import { useGardenStore } from '../../store/gardenStore';
import { useCurrentPlan } from '../../store/planStore';
import { Tabs } from '../controls/Tabs';
import { CalendarView } from './calendar/CalendarView';
import { ListView } from './ListView';
import { ScheduleNotes } from './ScheduleNotes';
import styles from './ScheduleView.module.css';
import { groupAlikePlants } from './scheduleViewModel';
import { usePlacedSchedule } from './usePlacedSchedule';

const TABS = [
  { value: 'list', label: 'List' },
  { value: 'calendar', label: 'Calendar' },
] as const;
export type ScheduleTab = (typeof TABS)[number]['value'];

export interface SchedulePlantInput {
  id: string;
  cultivarId: string;
  label?: string;
  /** Planned, if left out. */
  stage?: Stage;
  planEntryId?: string;
}

export interface ScheduleViewProps {
  plants: SchedulePlantInput[];
  defaultTab?: ScheduleTab;
  /** Opens the same schedule somewhere with more room, on the tab now showing. */
  onEnlarge?: (tab: ScheduleTab) => void;
}

export function ScheduleView({ plants, defaultTab = 'list', onEnlarge }: ScheduleViewProps) {
  const [tab, setTab] = useState<ScheduleTab>(defaultTab);
  const collection = useGardenStore((s) => s.garden.collection);
  const plan = useCurrentPlan();
  // Named here, so that a plant labeled as its cultivar and one with no label are alike. Matched
  // here, so that a plant linked to an entry and one that falls back to it are too.
  const groups = useMemo(
    () =>
      groupAlikePlants(
        plants.map((p) => ({
          ...p,
          label: p.label || (findCultivar(collection, p.cultivarId)?.name ?? p.cultivarId),
          planEntryId: plan ? entryFor({ ...p, stage: p.stage ?? 'planned' }, plan)?.id : undefined,
        })),
      ),
    [plants, collection, plan],
  );
  const { schedule, notes, year } = usePlacedSchedule(groups);
  const plantsById = useMemo(
    () =>
      new Map(
        groups.map((g) => [
          g.id,
          { ...g, label: g.count > 1 ? `${g.label} (${g.count})` : g.label },
        ]),
      ),
    [groups],
  );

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
          <div className={styles.head}>
            <Tabs className={styles.tabs} tabs={TABS} value={tab} onChange={setTab} />
            {onEnlarge && (
              <button type="button" className={styles.enlarge} onClick={() => onEnlarge(tab)}>
                Larger
              </button>
            )}
          </div>
          {tab === 'list' ? (
            <ListView schedule={schedule} plantsById={plantsById} planYear={year} />
          ) : (
            <CalendarView
              key={year}
              schedule={schedule}
              plantsById={plantsById}
              planYear={year}
              nameBars
            />
          )}
        </>
      )}
      <ScheduleNotes {...notes} />
    </div>
  );
}
