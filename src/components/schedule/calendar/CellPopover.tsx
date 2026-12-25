import type { ResolvedAction } from '@eric/planner';
import { getCultivar } from '../../../model/cultivars';
import { CloseButton, useEscapeLayer } from '../../modal/Modal';
import type { SchedulePlantInput } from '../ScheduleView';
import { formatDate, formatWindow } from '../scheduleViewModel';
import styles from './CellPopover.module.css';
import { barSpan } from './calendarLayout';

export type Selection =
  | { kind: 'day'; date: string; actions: ResolvedAction[] }
  | { kind: 'bar'; action: ResolvedAction };

export interface CellPopoverProps {
  selection: Selection;
  plantsById: Map<string, SchedulePlantInput>;
  onClose: () => void;
}

export function CellPopover({ selection, plantsById, onClose }: CellPopoverProps) {
  useEscapeLayer(onClose);

  const actions = selection.kind === 'day' ? selection.actions : [selection.action];
  const title = selection.kind === 'day' ? formatDate(selection.date) : `${selection.action.label}`;

  return (
    <aside className={styles.panel} role="dialog" aria-label="Schedule details">
      {/* Stays in view when the calendar behind it is scrolled down many months. */}
      <div className={styles.pinned}>
        <div className={styles.header}>
          <div className={styles.title}>{title}</div>
          <CloseButton onClick={onClose} />
        </div>
        <div className={styles.body}>
          {actions.length === 0 ? (
            <div className={styles.empty}>No actions on this day.</div>
          ) : (
            actions.map((a) => (
              <div key={`${a.plantId}:${a.actionId}`} className={styles.row}>
                <span className={styles.action}>{a.label}</span>
                <span className={styles.plant}>{plantLabel(plantsById, a)}</span>
                <span className={styles.window}>{dateAndWindow(a)}</span>
                {a.conflicts.length > 0 && (
                  <span className={styles.conflict}>! {a.conflicts.join(' · ')}</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  );
}

function dateAndWindow(a: ResolvedAction): string {
  const { from, to } = barSpan(a);
  return from === to ? formatDate(a.date) : `${formatDate(a.date)} (${formatWindow(from, to)})`;
}

function plantLabel(plantsById: Map<string, SchedulePlantInput>, a: ResolvedAction): string {
  const p = plantsById.get(a.plantId);
  if (p?.label) return p.label;
  return getCultivar(a.cultivarId)?.name ?? a.cultivarId;
}
