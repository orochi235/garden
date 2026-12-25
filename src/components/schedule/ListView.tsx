import type { ResolvedAction, Schedule } from '@eric/planner';
import { useState } from 'react';
import { getCultivar } from '../../model/cultivars';
import { barSpan } from './calendar/calendarLayout';
import type { SchedulePlantInput } from './ScheduleView';
import styles from './ScheduleView.module.css';
import { formatDate, formatWindow, groupByDate, groupByPlant } from './scheduleViewModel';

type ListMode = 'flat' | 'by-date' | 'by-plant';

export interface ListViewProps {
  schedule: Schedule;
  plantsById: Map<string, SchedulePlantInput>;
  defaultMode?: ListMode;
  /** Fixes the mode, and leaves out the control that switches it. */
  mode?: ListMode;
}

export function ListView({
  schedule,
  plantsById,
  defaultMode = 'by-date',
  mode: fixedMode,
}: ListViewProps) {
  const [chosen, setMode] = useState<ListMode>(defaultMode);
  const mode = fixedMode ?? chosen;

  return (
    <div>
      {!fixedMode && (
        <div className={styles.controls}>
          <span className={styles.toggle}>
            <ToggleBtn label="Flat" active={mode === 'flat'} onClick={() => setMode('flat')} />
            <ToggleBtn
              label="By date"
              active={mode === 'by-date'}
              onClick={() => setMode('by-date')}
            />
            <ToggleBtn
              label="By plant"
              active={mode === 'by-plant'}
              onClick={() => setMode('by-plant')}
            />
          </span>
        </div>
      )}

      {mode === 'flat' ? (
        <FlatList schedule={schedule} plantsById={plantsById} />
      ) : mode === 'by-date' ? (
        <ByDateList schedule={schedule} plantsById={plantsById} />
      ) : (
        <ByPlantList schedule={schedule} plantsById={plantsById} />
      )}
    </div>
  );
}

function ToggleBtn({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${styles.toggleBtn}${active ? ` ${styles.toggleBtnActive}` : ''}`}
    >
      {label}
    </button>
  );
}

function FlatList({
  schedule,
  plantsById,
}: {
  schedule: Schedule;
  plantsById: Map<string, SchedulePlantInput>;
}) {
  return (
    <div className={styles.list}>
      {schedule.actions.map((a) => (
        <div key={`${a.plantId}:${a.actionId}`} className={styles.row}>
          <RowDate action={a} />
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
}: {
  schedule: Schedule;
  plantsById: Map<string, SchedulePlantInput>;
}) {
  const groups = groupByDate(schedule.actions);
  return (
    <div>
      {groups.map((g) => (
        <div key={g.date} className={styles.section}>
          <div className={styles.sectionTitle}>{formatDate(g.date)}</div>
          {g.actions.map((a) => (
            <div key={`${a.plantId}:${a.actionId}`} className={styles.row}>
              <span className={styles.action}>{a.label}</span>
              <span className={styles.plant}>· {labelFor(plantsById, a)}</span>
              {barSpan(a).to > a.date && (
                <span className={styles.plant}>(window ends {formatDate(barSpan(a).to)})</span>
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
}: {
  schedule: Schedule;
  plantsById: Map<string, SchedulePlantInput>;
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
              <RowDate action={a} />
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

/** The action's date, with its window beside it when the date is one day of several. */
function RowDate({ action }: { action: ResolvedAction }) {
  const { from, to } = barSpan(action);
  return (
    <span className={styles.date}>
      {formatDate(action.date)}
      {from !== to && ` (${formatWindow(from, to)})`}
    </span>
  );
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
