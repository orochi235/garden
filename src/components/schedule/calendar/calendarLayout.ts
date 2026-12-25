import type { ResolvedAction } from '@eric/planner';

/** How many bars are drawn one above another before a day says how many more it has. */
export const MAX_LANES = 8;

/** The days an action's bar covers: its window, or only its date when that falls outside. */
export function barSpan({ date, earliest, latest }: ResolvedAction): { from: string; to: string } {
  return date >= earliest && date <= latest
    ? { from: earliest, to: latest }
    : { from: date, to: date };
}

/** The part of an action's bar that falls in one week of a month. */
export interface BarSegment {
  action: ResolvedAction;
  /** The weekdays it runs from and to, 0 to 6. */
  first: number;
  last: number;
  /** How many bars down it is drawn. */
  lane: number;
  /** The bar started before this part. */
  continuationLeft: boolean;
  /** The bar ends after this part. */
  continuationRight: boolean;
}

export interface DayLayout {
  /** ISO 'YYYY-MM-DD'. */
  date: string;
  /** False for padding days from the previous/next month. */
  inMonth: boolean;
  /** Every action whose bar covers this day. */
  actions: ResolvedAction[];
  /** How many of them have no lane, and so aren't drawn. */
  hiddenCount: number;
  /** Any action in this cell has a non-empty `conflicts` array. */
  hasConflict: boolean;
  isToday: boolean;
  /** Any action whose bar ends before today. */
  isOverdue: boolean;
}

export interface WeekLayout {
  /** Sunday first. */
  days: DayLayout[];
  segments: BarSegment[];
  /** How many lanes the segments take. */
  lanes: number;
}

export interface MonthLayout {
  year: number;
  /** 0-indexed (matches `Date.getMonth`). */
  month: number;
  /** Always exactly 6. */
  weeks: WeekLayout[];
  /** Total actions intersecting this month (sum over `inMonth` cells, capped vs hidden ignored). */
  actionCount: number;
}

/**
 * Build a 6×7 layout for the given (year, month).
 *
 * Pad days from previous/next month fill the grid edges so every row has 7
 * cells; pad days carry `inMonth: false` and no actions (we don't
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

  // One order for every week, so that a bar keeps its place as far as it can: first the earliest to
  // start, and of those the longest.
  const ordered = actions
    .map((action) => ({ action, ...barSpan(action) }))
    .sort((a, b) => compare(a.from, b.from) || compare(b.to, a.to));

  const weeks: WeekLayout[] = [];
  let actionCount = 0;
  for (let w = 0; w < 6; w++) {
    const days: DayLayout[] = [];
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(gridStart);
      cellDate.setDate(gridStart.getDate() + w * 7 + d);
      const iso = toIso(cellDate);
      const inMonth = cellDate.getMonth() === month && cellDate.getFullYear() === year;
      const dayActions = inMonth ? actionsCoveringDate(actions, iso) : [];
      actionCount += dayActions.length;
      days.push({
        date: iso,
        inMonth,
        actions: dayActions,
        hiddenCount: 0,
        hasConflict: dayActions.some((a) => a.conflicts.length > 0),
        isToday: iso === today,
        isOverdue: dayActions.some((a) => barSpan(a).to < today),
      });
    }

    const segments: BarSegment[] = [];
    /** The weekday each lane is taken up to. */
    const takenTo: number[] = [];
    for (const { action, from, to } of ordered) {
      const covers = ({ date, inMonth }: DayLayout) => inMonth && date >= from && date <= to;
      const first = days.findIndex(covers);
      if (first === -1) continue;
      const last = days.findLastIndex(covers);
      const free = takenTo.findIndex((taken) => taken < first);
      const lane = free === -1 ? takenTo.length : free;
      if (lane === MAX_LANES) {
        for (const day of days.slice(first, last + 1)) day.hiddenCount++;
        continue;
      }
      takenTo[lane] = last;
      segments.push({
        action,
        first,
        last,
        lane,
        continuationLeft: from < days[first].date,
        continuationRight: to > days[last].date,
      });
    }
    weeks.push({ days, segments, lanes: takenTo.length });
  }
  return { year, month, weeks, actionCount };
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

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
