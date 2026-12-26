import {
  type ActionDef,
  buildSchedule,
  byDateThenPlant,
  type Constraint,
  type ResolvedAction,
  type Schedule,
} from './engine';
import { resolveFrostDates } from './frostYears';
import type { Climate, CropTiming, Method, MethodTiming, PlanEntry } from './types';

export type EntryFlag =
  | 'needs-date'
  | 'frost-any-month'
  | 'outside-window' // too early, or too late for a crop counted from first frost
  | 'after-window' // later than the sources give for a crop counted from last frost
  | 'not-hardy'
  | 'no-timing';

export interface PlannedStep extends ResolvedAction {
  basis: string; // how the date was counted
  past: boolean;
  midpoint: boolean; // dated from the middle of the sources' range, as none names an ideal
  overdue: boolean; // only an order not yet placed: past, but what it brings can still be sown or planted
}

export interface PlannedEntry {
  entry: PlanEntry;
  method: Method | null;
  steps: PlannedStep[]; // in date order
  flags: EntryFlag[];
  hasIdealDate: boolean; // false leaves nothing to return to without an override
}

export type TimingLookup = (cropId: string, cultivarId: string) => CropTiming | undefined;

export interface PlanContext {
  climate: Climate;
  year: number;
  orderLeadWeeks: number;
  today: string;
  timingFor: TimingLookup;
}

interface Rule extends ActionDef {
  basis: string;
  midpoint?: boolean;
}

const DEFAULT_HARDEN_OFF_DAYS = 7;

export function planEntry(entry: PlanEntry, ctx: PlanContext): PlannedEntry {
  const flags: EntryFlag[] = [];
  if (ctx.climate.frostPattern === 'any-month') flags.push('frost-any-month');

  const crop = ctx.timingFor(entry.cropId, entry.cultivarId);
  const method =
    crop && (entry.method && crop.methods[entry.method] ? entry.method : crop.defaultMethod);
  const timing = method && crop?.methods[method];
  if (!crop || !method || !timing || (method === 'indoors' && !timing.weeksIndoors)) {
    return {
      entry,
      method: null,
      steps: [],
      flags: [...flags, 'no-timing'],
      hasIdealDate: false,
    };
  }

  const { zone } = ctx.climate;
  if (crop.minZone !== undefined && zone !== null && Number.parseInt(zone, 10) < crop.minZone) {
    flags.push('not-hardy');
  }

  const frost = resolveFrostDates(ctx.climate, ctx.year);
  const frostDate = timing.outdoor.anchor === 'last-frost' ? frost.lastFrost : frost.firstFrost;
  if (!frostDate && !entry.outdoorDate) {
    return { entry, method, steps: [], flags: [...flags, 'needs-date'], hasIdealDate: false };
  }

  const rules = compileRules(method, timing, entry.outdoorDate, frostDate, ctx.orderLeadWeeks);
  const { actions } = buildSchedule({
    plants: [{ id: entry.id, cultivarId: entry.cultivarId, actions: rules }],
    lastFrostDate: frost.lastFrost,
    firstFrostDate: frost.firstFrost,
    today: ctx.today,
  });

  // Rules are listed earliest first, which settles steps that share a date.
  const sequence = rules.map((r) => r.id);
  const steps = actions
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || sequence.indexOf(a.actionId) - sequence.indexOf(b.actionId),
    )
    .map((a) => {
      const { basis, midpoint = false } = rules[sequence.indexOf(a.actionId)];
      return { ...a, basis, midpoint, past: a.date < ctx.today, overdue: false };
    });

  // An order comes first, and the step it feeds second.
  const fed = steps.find((s) => s.actionId === sequence[1]);
  const order = steps.find((s) => s.actionId === sequence[0]);
  if (fed && order?.past && !entry.orderedOn) {
    order.overdue = ctx.today <= fed.date || ctx.today <= fed.latest;
  }

  const outdoor = steps.find((s) => s.actionId === sequence[sequence.length - 1]);
  if (outdoor && outdoor.date < outdoor.earliest) {
    flags.push('outside-window');
  } else if (outdoor && outdoor.date > outdoor.latest) {
    // Late planting costs the harvest only where the first frost ends the season.
    flags.push(timing.outdoor.anchor === 'first-frost' ? 'outside-window' : 'after-window');
  }

  return { entry, method, steps, flags, hasIdealDate: frostDate !== undefined };
}

export function toSchedule(planned: PlannedEntry[]): Schedule {
  const actions = planned.flatMap((p) => p.steps).sort(byDateThenPlant);
  return { actions, warnings: [] };
}

/** The entry's steps as engine actions, earliest first and the outdoor step last. */
function compileRules(
  method: Method,
  timing: MethodTiming,
  override: string | undefined,
  frostDate: string | undefined,
  orderLeadWeeks: number,
): Rule[] {
  const material = (method === 'plant' && timing.material) || 'seeds';
  const outdoorId = { indoors: 'transplant', direct: 'sow-outdoors', plant: 'plant-out' }[method];
  const outdoor: Rule = {
    id: outdoorId,
    label: {
      indoors: 'Transplant outdoors',
      direct: 'Sow outdoors',
      plant: `Plant ${material}`,
    }[method],
    ...outdoorTiming(timing.outdoor, override, frostDate !== undefined),
  };

  const orderLabel = `Order ${material}`;
  const orderDays = toDays(orderLeadWeeks);

  if (method !== 'indoors') {
    const doing = method === 'direct' ? 'sowing' : 'planting';
    return [daysBefore('order', orderLabel, outdoorId, orderDays, doing), outdoor];
  }

  const weeks = timing.weeksIndoors;
  // planEntry has already turned this away, as no timing.
  if (!weeks) throw new Error('An indoor method needs weeksIndoors.');
  const sow: Rule = {
    id: 'sow',
    label: 'Sow indoors',
    basis: relative(-toDays(weeks.ideal), 'transplant'),
    midpoint: weeks.idealIsMidpoint,
    constraints: [
      fromAction('lower', outdoorId, toDays(weeks.max)),
      fromAction('ideal', outdoorId, toDays(weeks.ideal)),
      fromAction('upper', outdoorId, toDays(weeks.min)),
    ],
  };
  const hardenOffDays = timing.hardenOffDays ?? DEFAULT_HARDEN_OFF_DAYS;
  return [
    daysBefore('order', orderLabel, 'sow', orderDays, 'sowing'),
    sow,
    daysBefore('harden-off', 'Harden off', outdoorId, hardenOffDays, 'transplant'),
    outdoor,
  ];
}

/** The window comes from the frost date; an override moves the date and leaves the window. */
function outdoorTiming(
  { anchor, weeks }: MethodTiming['outdoor'],
  override: string | undefined,
  hasFrostDate: boolean,
): Pick<Rule, 'basis' | 'midpoint' | 'constraints'> {
  // planEntry stops short when there is neither a frost date nor an override.
  if (!hasFrostDate) {
    const onDate: Constraint['anchor'] = { kind: 'absolute', date: override as string };
    return { basis: 'your date', constraints: [{ kind: 'exact', anchor: onDate }] };
  }
  const fromFrost = (kind: Constraint['kind'], w: number): Constraint => ({
    kind,
    anchor: { kind: anchor },
    offset: { amount: toDays(w), unit: 'days' },
  });
  return {
    basis: override ? 'your date' : relative(toDays(weeks.ideal), anchor.replace('-', ' ')),
    midpoint: !override && weeks.idealIsMidpoint,
    constraints: [
      fromFrost('lower', weeks.min),
      override
        ? { kind: 'ideal', anchor: { kind: 'absolute', date: override } }
        : fromFrost('ideal', weeks.ideal),
      fromFrost('upper', weeks.max),
    ],
  };
}

function fromAction(kind: Constraint['kind'], actionId: string, daysEarlier: number): Constraint {
  return {
    kind,
    anchor: { kind: 'action', actionId },
    offset: { amount: -daysEarlier, unit: 'days' },
  };
}

function daysBefore(
  id: string,
  label: string,
  actionId: string,
  days: number,
  doing: string,
): Rule {
  return {
    id,
    label,
    basis: relative(-days, doing),
    constraints: [fromAction('exact', actionId, days)],
  };
}

function toDays(weeks: number): number {
  return Math.round(weeks * 7);
}

/** '2 weeks after last frost', '18 days before transplant', 'on first frost'. */
function relative(days: number, event: string): string {
  if (days === 0) return `on ${event}`;
  const size = Math.abs(days);
  const [count, unit] = size % 7 === 0 ? [size / 7, 'week'] : [size, 'day'];
  return `${count} ${unit}${count === 1 ? '' : 's'} ${days < 0 ? 'before' : 'after'} ${event}`;
}
