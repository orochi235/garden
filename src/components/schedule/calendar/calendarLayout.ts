import type { ResolvedAction } from '@eric/planner';

export const MAX_VISIBLE_BARS = 3;

/** The days an action's bar covers: its window, or only its date when that falls outside. */
export function barSpan({ date, earliest, latest }: ResolvedAction): { from: string; to: string } {
  return date >= earliest && date <= latest
    ? { from: earliest, to: latest }
    : { from: date, to: date };
}

export interface CellPlacement {
  action: ResolvedAction;
  /** The bar started before this cell. */
  continuationLeft: boolean;
  /** The bar ends after this cell. */
  continuationRight: boolean;
}

export interface DayLayout {
  /** ISO 'YYYY-MM-DD'. */
  date: string;
  /** False for padding days from the previous/next month. */
  inMonth: boolean;
  /** Capped at `MAX_VISIBLE_BARS`. */
  visible: CellPlacement[];
  /** Number of actions hidden beyond the cap. */
  hiddenCount: number;
  /** Any action in this cell has a non-empty `conflicts` array. */
  hasConflict: boolean;
  isToday: boolean;
  /** Any action whose bar ends before today. */
  isOverdue: boolean;
}

export interface MonthLayout {
  year: number;
  /** 0-indexed (matches `Date.getMonth`). */
  month: number;
  /** Always exactly 6 rows of 7 days, Sunday-first. */
  weeks: DayLayout[][];
  /** Total actions intersecting this month (sum over `inMonth` cells, capped vs hidden ignored). */
  actionCount: number;
}

/**
 * Build a 6×7 layout for the given (year, month).
 *
 * Pad days from previous/next month fill the grid edges so every row has 7
 * cells; pad days carry `inMonth: false` and an empty `visible` list (we don't
 * spill bars into pad days — they're visual placeholders for week alignment).
 */
export function layoutMonth(
  year: number,
  month: number,
  actions: readonly ResolvedAction[],
  today: string,
): MonthLayout {
  const first = new Date(year, month, 1);
  // Sunday-first: getDay() returns 0..6 where 0=Sunday. So subtract that many days.
  const gridStart = new Date(year, month, 1 - first.getDay());

  const weeks: DayLayout[][] = [];
  let actionCount = 0;
  for (let w = 0; w < 6; w++) {
    const row: DayLayout[] = [];
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(gridStart);
      cellDate.setDate(gridStart.getDate() + w * 7 + d);
      const iso = toIso(cellDate);
      const inMonth = cellDate.getMonth() === month && cellDate.getFullYear() === year;
      if (!inMonth) {
        row.push({
          date: iso,
          inMonth: false,
          visible: [],
          hiddenCount: 0,
          hasConflict: false,
          isToday: iso === today,
          isOverdue: false,
        });
        continue;
      }
      const dayActions = actionsCoveringDate(actions, iso);
      actionCount += dayActions.length;
      const visible = dayActions.slice(0, MAX_VISIBLE_BARS).map((a) => {
        const { from, to } = barSpan(a);
        return { action: a, continuationLeft: from < iso, continuationRight: to > iso };
      });
      const hiddenCount = Math.max(0, dayActions.length - MAX_VISIBLE_BARS);
      const hasConflict = dayActions.some((a) => a.conflicts.length > 0);
      const isOverdue = dayActions.some((a) => barSpan(a).to < today);
      row.push({
        date: iso,
        inMonth: true,
        visible,
        hiddenCount,
        hasConflict,
        isToday: iso === today,
        isOverdue,
      });
    }
    weeks.push(row);
  }
  return { year, month, weeks, actionCount };
}

/** A longer run of months without a bar is left out of the full season. */
const MAX_EMPTY_MONTHS = 6;

/**
 * Every month with a bar in it, and the short gaps between them. Used by
 * `viewScope === 'season'`.
 */
export function monthsCoveringActions(
  actions: readonly ResolvedAction[],
): Array<{ year: number; month: number }> {
  // Months counted from year 0, so that they can be compared and stepped through.
  const monthOf = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
  const covered = new Set<number>();
  for (const { from, to } of actions.map(barSpan)) {
    for (let m = monthOf(from); m <= monthOf(to); m++) covered.add(m);
  }
  const out: Array<{ year: number; month: number }> = [];
  let previous: number | undefined;
  for (const month of [...covered].sort((a, b) => a - b)) {
    const gap = previous === undefined ? 0 : month - previous - 1;
    for (let m = month - (gap <= MAX_EMPTY_MONTHS ? gap : 0); m <= month; m++) {
      out.push({ year: Math.floor(m / 12), month: m % 12 });
    }
    previous = month;
  }
  return out;
}

export function actionsCoveringDate(
  actions: readonly ResolvedAction[],
  iso: string,
): ResolvedAction[] {
  return actions.filter((a) => {
    const { from, to } = barSpan(a);
    return iso >= from && iso <= to;
  });
}

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Today as a local ISO string. */
export function todayIso(): string {
  return toIso(new Date());
}
