import type { ResolvedAction, Schedule } from '@eric/planner';
import { useState } from 'react';
import { getCultivar } from '../../model/cultivars';
import { Segmented } from '../controls/Segmented';
import { barSpan } from './calendar/calendarLayout';
import type { SchedulePlantInput } from './ScheduleView';
import styles from './ScheduleView.module.css';
import { formatDate, formatDateAndWindow, groupByDate, groupByPlant } from './scheduleViewModel';

const MODES = [
  { value: 'flat', label: 'Flat' },
  { value: 'by-date', label: 'By date' },
  { value: 'by-plant', label: 'By plant' },
] as const;
type ListMode = (typeof MODES)[number]['value'];

export interface ListViewProps {
  schedule: Schedule;
  plantsById: Map<string, SchedulePlantInput>;
  defaultMode?: ListMode;
  /** Fixes the mode, and leaves out the control that switches it. */
  mode?: ListMode;
  /** The plan's year. A date in another year says which. */
  planYear?: number;
}

export function ListView({
  schedule,
  plantsById,
  defaultMode = 'by-date',
  mode: fixedMode,
  planYear,
}: ListViewProps) {
  const [chosen, setMode] = useState<ListMode>(defaultMode);
  const mode = fixedMode ?? chosen;

  return (
    <div>
      {!fixedMode && (
        <div className={styles.controls}>
          <Segmented label="Group the list" segments={MODES} value={mode} onChange={setMode} />
        </div>
      )}

      {mode === 'flat' ? (
        <FlatList schedule={schedule} plantsById={plantsById} planYear={planYear} />
      ) : mode === 'by-date' ? (
        <ByDateList schedule={schedule} plantsById={plantsById} planYear={planYear} />
      ) : (
        <ByPlantList schedule={schedule} plantsById={plantsById} planYear={planYear} />
      )}
    </div>
  );
}

function FlatList({
  schedule,
  plantsById,
  planYear,
}: {
  schedule: Schedule;
  plantsById: Map<string, SchedulePlantInput>;
  planYear?: number;
}) {
  return (
    <div className={styles.list}>
      {schedule.actions.map((a) => (
        <div key={`${a.plantId}:${a.actionId}`} className={styles.row}>
          <RowDate action={a} planYear={planYear} />
          <span className={styles.action}>{a.label}</span>
          <span className={styles.plant}>· {labelFor(plantsById, a)}</span>
          {a.conflicts.length > 0 && (
            <span className={styles.conflict} title={a.conflicts.join('\n')}>
              !
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function ByDateList({
  schedule,
  plantsById,
  planYear,
}: {
  schedule: Schedule;
  plantsById: Map<string, SchedulePlantInput>;
  planYear?: number;
}) {
  const groups = groupByDate(schedule.actions);
  return (
    <div>
      {groups.map((g) => (
        <div key={g.date} className={styles.section}>
          <div className={styles.sectionTitle}>{formatDate(g.date, planYear)}</div>
          {g.actions.map((a) => (
            <div key={`${a.plantId}:${a.actionId}`} className={styles.row}>
              <span className={styles.action}>{a.label}</span>
              <span className={styles.plant}>· {labelFor(plantsById, a)}</span>
              {barSpan(a).to > a.date && (
                <span className={styles.plant}>
                  (window ends {formatDate(barSpan(a).to, planYear)})
                </span>
              )}
              {a.conflicts.length > 0 && (
                <span className={styles.conflict} title={a.conflicts.join('\n')}>
                  !
                </span>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function ByPlantList({
  schedule,
  plantsById,
  planYear,
}: {
  schedule: Schedule;
  plantsById: Map<string, SchedulePlantInput>;
  planYear?: number;
}) {
  const groups = groupByPlant(schedule.actions);
  return (
    <div>
      {groups.map((g) => (
        <div key={g.plantId} className={styles.section}>
          <div className={styles.sectionTitle}>
            {labelForPlant(plantsById, g.plantId, g.cultivarId)}
          </div>
          {g.actions.map((a) => (
            <div key={`${a.plantId}:${a.actionId}`} className={styles.row}>
              <RowDate action={a} planYear={planYear} />
              <span className={styles.action}>{a.label}</span>
              {a.conflicts.length > 0 && (
                <span className={styles.conflict} title={a.conflicts.join('\n')}>
                  !
                </span>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function RowDate({ action, planYear }: { action: ResolvedAction; planYear?: number }) {
  return <span className={styles.date}>{formatDateAndWindow(action, planYear)}</span>;
}

function labelFor(
  plantsById: Map<string, SchedulePlantInput>,
  a: { plantId: string; cultivarId: string },
): string {
  const p = plantsById.get(a.plantId);
  if (p?.label) return p.label;
  return getCultivar(a.cultivarId)?.name ?? a.cultivarId;
}

function labelForPlant(
  plantsById: Map<string, SchedulePlantInput>,
  plantId: string,
  cultivarId: string,
): string {
  const p = plantsById.get(plantId);
  if (p?.label) return p.label;
  return getCultivar(cultivarId)?.name ?? cultivarId;
}
