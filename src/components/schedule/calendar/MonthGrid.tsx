import type { ResolvedAction } from '@eric/planner';
import { useMemo, useState } from 'react';
import { getCultivar } from '../../../model/cultivars';
import { barColor, type ColorEncoding } from './barColors';
import { barSpan, type CellPlacement, type DayLayout, layoutMonth } from './calendarLayout';
import styles from './MonthGrid.module.css';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface MonthGridProps {
  year: number;
  /** 0-indexed. */
  month: number;
  actions: ResolvedAction[];
  today: string;
  colorEncoding: ColorEncoding;
  /** When false, an empty month renders as a collapsed strip; click expands. */
  collapseWhenEmpty?: boolean;
  /** What a bar says. The action's label, unless given. */
  barLabel?: (action: ResolvedAction) => string;
  onSelectDay: (date: string) => void;
  onSelectBar: (action: ResolvedAction) => void;
}

export function MonthGrid({
  year,
  month,
  actions,
  today,
  colorEncoding,
  collapseWhenEmpty = true,
  onSelectDay,
  onSelectBar,
  barLabel = (action) => action.label,
}: MonthGridProps) {
  const layout = useMemo(
    () => layoutMonth(year, month, actions, today),
    [year, month, actions, today],
  );
  const [expanded, setExpanded] = useState(false);

  const title = `${MONTH_NAMES[month]} ${year}`;

  if (collapseWhenEmpty && layout.actionCount === 0 && !expanded) {
    return (
      <div className={styles.month}>
        {/* biome-ignore lint/a11y/useSemanticElements: collapsed-month block is a grid container; a native <button> would inherit layout-breaking UA chrome. Keyboard + role provided. */}
        <div
          className={styles.emptyMonth}
          role="button"
          tabIndex={0}
          onClick={() => setExpanded(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setExpanded(true);
            }
          }}
        >
          {title} — no actions (click to expand)
        </div>
      </div>
    );
  }

  return (
    <div className={styles.month}>
      <div className={styles.title}>{title}</div>
      <div className={styles.grid}>
        {WEEKDAYS.map((w) => (
          <div key={w} className={styles.weekdayHeader}>
            {w}
          </div>
        ))}
        {layout.weeks.flat().map((cell) => (
          <Cell
            key={cell.date}
            cell={cell}
            today={today}
            colorEncoding={colorEncoding}
            onSelectDay={onSelectDay}
            onSelectBar={onSelectBar}
            barLabel={barLabel}
          />
        ))}
      </div>
    </div>
  );
}

interface CellProps {
  cell: DayLayout;
  today: string;
  colorEncoding: ColorEncoding;
  onSelectDay: (date: string) => void;
  onSelectBar: (action: ResolvedAction) => void;
  barLabel: (action: ResolvedAction) => string;
}

function Cell({ cell, today, colorEncoding, onSelectDay, onSelectBar, barLabel }: CellProps) {
  if (!cell.inMonth) {
    return <div className={`${styles.cell} ${styles.cellPad}`} />;
  }
  const day = Number(cell.date.split('-')[2]);
  const busy = cell.hiddenCount > 0;
  const classes = [
    styles.cell,
    cell.isToday && styles.cellToday,
    busy && styles.cellBusy,
    cell.isOverdue && styles.cellOverdue,
    cell.hasConflict && styles.cellConflict,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    // biome-ignore lint/a11y/useSemanticElements: day cell contains interactive <Bar> buttons; nesting them in a native <button> is invalid HTML. Keyboard + role provided.
    <div
      className={classes}
      role="button"
      tabIndex={0}
      onClick={() => onSelectDay(cell.date)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectDay(cell.date);
        }
      }}
    >
      <div className={`${styles.dayNum} ${cell.isToday ? styles.dayNumToday : ''}`}>{day}</div>
      {cell.visible.map((p) => (
        <Bar
          key={`${p.action.plantId}:${p.action.actionId}`}
          placement={p}
          today={today}
          colorEncoding={colorEncoding}
          onSelect={onSelectBar}
          label={barLabel(p.action)}
        />
      ))}
      {busy && <div className={styles.busyHint}>+{cell.hiddenCount} more</div>}
    </div>
  );
}

interface BarProps {
  placement: CellPlacement;
  today: string;
  colorEncoding: ColorEncoding;
  onSelect: (action: ResolvedAction) => void;
  label: string;
}

function Bar({ placement, today, colorEncoding, onSelect, label }: BarProps) {
  const { action, continuationLeft, continuationRight } = placement;
  const cultivar = getCultivar(action.cultivarId) ?? null;
  const color = barColor(colorEncoding, { action, cultivar, today });
  const overdue = barSpan(action).to < today;
  const classes = [
    styles.bar,
    overdue && styles.barOverdue,
    continuationLeft && styles.barContinueLeft,
    continuationRight && styles.barContinueRight,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div
      className={classes}
      style={{ background: color.bg, color: color.fg }}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(action);
      }}
    >
      <span className={styles.barLabel}>
        {continuationLeft ? '…' : ''}
        {label}
        {continuationRight ? '…' : ''}
      </span>
    </div>
  );
}
