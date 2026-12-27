import type { ResolvedAction } from '@eric/planner';
import type { GroundTime } from '../../model/groundTime';
import type { Stage } from '../../model/planLinks';
import { barSpan } from './calendar/calendarLayout';

export interface DateGroup {
  date: string;
  actions: ResolvedAction[];
}

export interface PlantGroup {
  plantId: string;
  cultivarId: string;
  actions: ResolvedAction[];
}

/**
 * Group actions by their `date`. Input is assumed already sorted by the
 * engine (date, then plantId).
 */
export function groupByDate(actions: ResolvedAction[]): DateGroup[] {
  const out: DateGroup[] = [];
  let current: DateGroup | null = null;
  for (const a of actions) {
    if (!current || current.date !== a.date) {
      current = { date: a.date, actions: [] };
      out.push(current);
    }
    current.actions.push(a);
  }
  return out;
}

/**
 * Group actions by plantId. Within each group, actions stay in their
 * original (chronological) order.
 */
export function groupByPlant(actions: ResolvedAction[]): PlantGroup[] {
  const byId = new Map<string, PlantGroup>();
  for (const a of actions) {
    let group = byId.get(a.plantId);
    if (!group) {
      group = { plantId: a.plantId, cultivarId: a.cultivarId, actions: [] };
      byId.set(a.plantId, group);
    }
    group.actions.push(a);
  }
  return [...byId.values()];
}

/**
 * One of each plant with the same cultivar, label, and plan entry, the first, with how many there
 * are. Seedlings are kept apart, as they are dated by their own rule.
 */
export function groupAlikePlants<
  T extends { cultivarId: string; label?: string; planEntryId?: string; stage?: Stage },
>(plants: readonly T[]): (T & { count: number })[] {
  const groups = new Map<string, T & { count: number }>();
  for (const plant of plants) {
    const { cultivarId, label, planEntryId, stage } = plant;
    const key = JSON.stringify([cultivarId, label, planEntryId, stage === 'seedling']);
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { ...plant, count: 1 });
  }
  return [...groups.values()];
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** "Mon D", with the year when it differs from `planYear`, the plan's. */
export function formatDate(iso: string, planYear?: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const day = `${MONTH_NAMES[m - 1]} ${d}`;
  return planYear === undefined || y === planYear ? day : `${day}, ${y}`;
}

/** "Mon D" when earliest === latest, otherwise "Mon D – Mon D". */
export function formatWindow(earliest: string, latest: string, planYear?: number): string {
  if (earliest === latest) return formatDate(earliest, planYear);
  return `${formatDate(earliest, planYear)} – ${formatDate(latest, planYear)}`;
}

/** When a plant is in the ground: "May 18 – about Oct 14", or "from May 18", or nothing if no one knows. */
export function formatGroundTime(
  { from, to, estimated }: GroundTime,
  planYear?: number,
): string | undefined {
  if (!from) return undefined;
  const start = formatDate(from, planYear);
  if (!to) return `from ${start}`;
  return `${start} – ${estimated ? 'about ' : ''}${formatDate(to, planYear)}`;
}

/** An action's date, with its window beside it, naming neither end of the window twice. */
export function formatDateAndWindow(action: ResolvedAction, planYear?: number): string {
  const { from, to } = barSpan(action);
  const show = (iso: string) => formatDate(iso, planYear);
  const date = show(action.date);
  if (from === to) return date;
  if (action.date === from) return `${date} (to ${show(to)})`;
  if (action.date === to) return `${date} (from ${show(from)})`;
  return `${date} (${formatWindow(from, to, planYear)})`;
}
