import type { ResolvedAction, Schedule } from '@eric/planner';
import { useId, useMemo, useState } from 'react';
import type { SchedulePlantInput } from '../ScheduleView';
import type { ColorEncoding } from './barColors';
import styles from './CalendarView.module.css';
import { CellPopover, type Selection } from './CellPopover';
import { actionsCoveringDate, monthsCoveringActions, todayIso } from './calendarLayout';
import { MonthGrid } from './MonthGrid';

type ViewScope = 'month' | 'season';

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

export interface CalendarViewProps {
  schedule: Schedule;
  plantsById: Map<string, SchedulePlantInput>;
  className?: string;
  /** Leads each bar with its plant's label, for telling several apart. */
  nameBars?: boolean;
  /** The plan's year. A date in another year says which. */
  planYear?: number;
}

export function CalendarView({
  schedule,
  plantsById,
  className,
  nameBars,
  planYear,
}: CalendarViewProps) {
  const barLabel = nameBars
    ? (a: ResolvedAction) => `${plantsById.get(a.plantId)?.label ?? a.cultivarId} · ${a.label}`
    : undefined;
  const seasonMonths = useMemo(() => monthsCoveringActions(schedule.actions), [schedule.actions]);
  const seasonHasMultiple = seasonMonths.length > 1;

  // Default to the earliest action's month; fall back to today's month.
  const initialMonth = useMemo(() => {
    if (seasonMonths.length > 0) return seasonMonths[0];
    const t = new Date();
    return { year: t.getFullYear(), month: t.getMonth() };
  }, [seasonMonths]);

  const [viewScope, setViewScope] = useState<ViewScope>('month');
  const [focused, setFocused] = useState(initialMonth);
  const [colorEncoding, setColorEncoding] = useState<ColorEncoding>('by-action');
  const [selection, setSelection] = useState<Selection | null>(null);
  /** The month picked in, which the details follow. */
  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const colorId = useId();

  const today = todayIso();

  const monthsToRender = viewScope === 'season' ? seasonMonths : [focused];

  // After the last month, once the one picked in isn't showing.
  const detailsAfter =
    monthsToRender.find((m) => m.year === selectedMonth.year && m.month === selectedMonth.month) ??
    monthsToRender[monthsToRender.length - 1];

  function prevMonth() {
    let { year, month } = focused;
    month--;
    if (month < 0) {
      month = 11;
      year--;
    }
    setFocused({ year, month });
  }

  function nextMonth() {
    let { year, month } = focused;
    month++;
    if (month > 11) {
      month = 0;
      year++;
    }
    setFocused({ year, month });
  }

  function todayMonth() {
    const t = new Date();
    setFocused({ year: t.getFullYear(), month: t.getMonth() });
  }

  if (schedule.actions.length === 0) {
    return (
      <div className={styles.root}>
        <div className={styles.empty}>No actions in this schedule.</div>
      </div>
    );
  }

  return (
    <div className={`${styles.root} ${className ?? ''}`}>
      <div className={styles.controls}>
        <span className={styles.scope}>
          <ScopeBtn
            label="Month"
            active={viewScope === 'month'}
            onClick={() => setViewScope('month')}
          />
          <ScopeBtn
            label="Full season"
            active={viewScope === 'season'}
            onClick={() => setViewScope('season')}
            disabled={!seasonHasMultiple}
            title={seasonHasMultiple ? '' : 'Only one month in range'}
          />
        </span>

        {viewScope === 'month' && (
          <span className={styles.nav}>
            <button
              type="button"
              className={styles.navBtn}
              onClick={prevMonth}
              aria-label="Previous month"
            >
              ‹
            </button>
            <span className={styles.navLabel}>
              {MONTH_NAMES[focused.month]} {focused.year}
            </span>
            <button
              type="button"
              className={styles.navBtn}
              onClick={nextMonth}
              aria-label="Next month"
            >
              ›
            </button>
            <button type="button" className={styles.navBtn} onClick={todayMonth}>
              Today
            </button>
          </span>
        )}

        <span className={styles.encoding}>
          <label
            htmlFor={colorId}
            style={{ fontSize: 12, marginRight: 4, color: 'var(--color-text-muted)' }}
          >
            Color:
          </label>
          <select
            id={colorId}
            className={styles.encodingSelect}
            value={colorEncoding}
            onChange={(e) => setColorEncoding(e.target.value as ColorEncoding)}
          >
            <option value="by-action">By action</option>
            <option value="by-plant">By plant</option>
            <option value="by-urgency">By urgency</option>
            <option value="mono">Mono</option>
          </select>
        </span>
      </div>

      <div className={`${styles.gridArea} ${selection ? styles.withDetails : ''}`}>
        {monthsToRender.map((shown) => {
          const { year, month } = shown;
          const select = (next: Selection) => {
            setSelection(next);
            setSelectedMonth(shown);
          };
          return (
            <div key={`${year}-${month}`} className={styles.monthRow}>
              <MonthGrid
                year={year}
                month={month}
                actions={schedule.actions}
                today={today}
                colorEncoding={colorEncoding}
                collapseWhenEmpty={viewScope === 'season'}
                onSelectDay={(date) =>
                  select({
                    kind: 'day',
                    date,
                    actions: actionsCoveringDate(schedule.actions, date),
                  })
                }
                onSelectBar={(action) => select({ kind: 'bar', action })}
                barLabel={barLabel}
              />
              {selection && shown === detailsAfter && (
                <CellPopover
                  selection={selection}
                  plantsById={plantsById}
                  planYear={planYear}
                  onClose={() => setSelection(null)}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ScopeBtn({
  label,
  active,
  onClick,
  disabled,
  title,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`${styles.scopeBtn}${active ? ` ${styles.scopeBtnActive}` : ''}`}
    >
      {label}
    </button>
  );
}
