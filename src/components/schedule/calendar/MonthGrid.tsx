import type { ResolvedAction } from '@eric/planner';
import { type CSSProperties, useMemo, useState } from 'react';
import { getCultivar } from '../../../model/cultivars';
import { barColor, type ColorEncoding } from './barColors';
import {
  type BarSegment,
  barSpan,
  type DayLayout,
  layoutMonth,
  type WeekLayout,
} from './calendarLayout';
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
        {layout.weeks.map((week) => (
          <Week
            key={week.days[0].date}
            week={week}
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

interface WeekProps {
  week: WeekLayout;
  today: string;
  colorEncoding: ColorEncoding;
  onSelectDay: (date: string) => void;
  onSelectBar: (action: ResolvedAction) => void;
  barLabel: (action: ResolvedAction) => string;
}

function Week({ week, today, colorEncoding, onSelectDay, onSelectBar, barLabel }: WeekProps) {
  return (
    <div className={styles.week} style={{ '--lanes': week.lanes } as CSSProperties}>
      {week.days.map((day) => (
        <Cell key={day.date} cell={day} onSelectDay={onSelectDay} barLabel={barLabel} />
      ))}
      {week.segments.map((segment) => (
        <Bar
          key={`${segment.action.plantId}:${segment.action.actionId}`}
          segment={segment}
          today={today}
          colorEncoding={colorEncoding}
          onSelect={onSelectBar}
          label={barLabel(segment.action)}
        />
      ))}
    </div>
  );
}

interface CellProps {
  cell: DayLayout;
  onSelectDay: (date: string) => void;
  barLabel: (action: ResolvedAction) => string;
}

function Cell({ cell, onSelectDay, barLabel }: CellProps) {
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
    // biome-ignore lint/a11y/useSemanticElements: a native <button> would inherit layout-breaking UA chrome. Keyboard + role provided.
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
      {/* The bars are drawn over the week, so each day says for itself what is on it. */}
      <span className={styles.spoken}>{cell.actions.map(barLabel).join(', ')}</span>
      {busy && (
        <div className={styles.busyHint} aria-hidden="true">
          +{cell.hiddenCount} <span className={styles.busyWord}>more</span>
        </div>
      )}
    </div>
  );
}

interface BarProps {
  segment: BarSegment;
  today: string;
  colorEncoding: ColorEncoding;
  onSelect: (action: ResolvedAction) => void;
  label: string;
}

function Bar({ segment, today, colorEncoding, onSelect, label }: BarProps) {
  const { action, first, last, lane, continuationLeft, continuationRight } = segment;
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
  const place = { '--first': first, '--days': last - first + 1, '--lane': lane } as CSSProperties;
  return (
    <div
      className={classes}
      style={{ ...place, background: color.bg, color: color.fg }}
      title={label}
      aria-hidden="true"
      onClick={() => onSelect(action)}
    >
      <span className={styles.barLabel}>{label}</span>
    </div>
  );
}
