/**
 * Scheduling engine: given plants and reference dates, produces a chronological
 * schedule of dated actions.
 */

import { addOffset, type Offset } from './dates';

export type Anchor =
  | { kind: 'last-frost' }
  | { kind: 'first-frost' }
  | { kind: 'absolute'; date: string } // ISO 'YYYY-MM-DD'
  | { kind: 'today' }
  | { kind: 'action'; actionId: string }; // ref to another action in the same plant

export interface Constraint {
  // An ideal sets the date and is not a bound. The last of several wins.
  kind: 'lower' | 'upper' | 'exact' | 'ideal';
  anchor: Anchor;
  offset?: Offset;
}

export interface ActionDef {
  id: string;
  label: string;
  constraints: Constraint[];
}

export interface ScheduleInputs {
  plants: Array<{
    id: string;
    cultivarId: string;
    actions: ActionDef[];
  }>;
  lastFrostDate?: string;
  firstFrostDate?: string;
  today: string;
}

export interface ResolvedAction {
  plantId: string;
  cultivarId: string;
  actionId: string;
  label: string;
  date: string; // 'YYYY-MM-DD': the ideal, or else earliest
  earliest: string;
  latest: string; // == earliest when single-point
  conflicts: string[]; // empty when ok
}

export interface Schedule {
  actions: ResolvedAction[]; // sorted by date, then by plantId
  warnings: string[];
}

export interface AnchorContext {
  lastFrostDate?: string;
  firstFrostDate?: string;
  today: string;
  actionDates: Map<string, string>; // actionId → already-resolved date
}

/**
 * Resolve an Anchor against the supplied context. Returns null when the
 * anchor refers to data that wasn't provided (e.g. last-frost when the
 * caller didn't supply one). Caller decides how to handle: skip the
 * action and emit a warning.
 */
export function resolveAnchor(anchor: Anchor, ctx: AnchorContext): string | null {
  switch (anchor.kind) {
    case 'last-frost':
      return ctx.lastFrostDate ?? null;
    case 'first-frost':
      return ctx.firstFrostDate ?? null;
    case 'absolute':
      return anchor.date;
    case 'today':
      return ctx.today;
    case 'action':
      return ctx.actionDates.get(anchor.actionId) ?? null;
  }
}

/**
 * Resolve a Constraint to a single ISO date. Returns null when the
 * constraint's anchor cannot be resolved (caller drops the action).
 */
export function resolveConstraint(c: Constraint, ctx: AnchorContext): string | null {
  const anchorDate = resolveAnchor(c.anchor, ctx);
  if (anchorDate === null) return null;
  if (!c.offset) return anchorDate;
  return addOffset(anchorDate, c.offset);
}

/**
 * Compute a schedule for a list of plants.
 *
 * Resolution order:
 *   1. For each plant, topologically sort its actions over `action`-anchor refs.
 *   2. For each action in order: resolve every constraint, intersect bounds.
 *   3. Sort the flat output by (date, plantId).
 *
 * Cycles, missing anchor data, and a missing bound drop the affected actions and append a warning.
 */
export function buildSchedule(inputs: ScheduleInputs): Schedule {
  const out: ResolvedAction[] = [];
  const warnings: string[] = [];

  for (const plant of inputs.plants) {
    const sorted = topoSortActions(plant.actions);
    if (sorted.cycles.length > 0) {
      for (const cycleIds of sorted.cycles) {
        warnings.push(`Cycle in actions for plant ${plant.id}: ${cycleIds.join(' → ')}`);
      }
    }
    const actionDates = new Map<string, string>();
    for (const a of sorted.ordered) {
      const ctx: AnchorContext = {
        lastFrostDate: inputs.lastFrostDate,
        firstFrostDate: inputs.firstFrostDate,
        today: inputs.today,
        actionDates,
      };
      let lower: string | null = null;
      let upper: string | null = null;
      let ideal: string | null = null;
      let missing: string | null = null;
      const conflicts: string[] = [];
      for (const c of a.constraints) {
        const date = resolveConstraint(c, ctx);
        if (date === null) {
          missing = describeAnchor(c.anchor);
          break;
        }
        if (c.kind === 'ideal') ideal = date;
        if (c.kind === 'lower' || c.kind === 'exact') {
          lower = maxDate(lower, date);
        }
        if (c.kind === 'upper' || c.kind === 'exact') {
          upper = minDate(upper, date);
        }
      }
      if (missing !== null) {
        warnings.push(`Plant ${plant.id} action "${a.id}" dropped: missing anchor ${missing}`);
        continue;
      }
      if (lower === null || upper === null) {
        const bound = lower ? 'upper' : upper ? 'lower' : 'lower or upper';
        warnings.push(`Plant ${plant.id} action "${a.id}" dropped: no ${bound} bound`);
        continue;
      }
      if (lower > upper) {
        conflicts.push(`Lower bound ${lower} is after upper bound ${upper}`);
      }
      const date = ideal ?? lower;
      actionDates.set(a.id, date);
      out.push({
        plantId: plant.id,
        cultivarId: plant.cultivarId,
        actionId: a.id,
        label: a.label,
        date,
        earliest: lower,
        latest: upper,
        conflicts,
      });
    }
  }

  return { actions: out.sort(byDateThenPlant), warnings };
}

/** The order of a schedule's actions: by date, then by plant id in code units. */
export function byDateThenPlant(a: ResolvedAction, b: ResolvedAction): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  return a.plantId < b.plantId ? -1 : a.plantId > b.plantId ? 1 : 0;
}

function topoSortActions(actions: ActionDef[]): {
  ordered: ActionDef[];
  cycles: string[][];
} {
  const byId = new Map(actions.map((a) => [a.id, a]));
  const deps = new Map<string, Set<string>>();
  for (const a of actions) {
    const set = new Set<string>();
    for (const c of a.constraints) {
      if (c.anchor.kind === 'action' && byId.has(c.anchor.actionId)) {
        set.add(c.anchor.actionId);
      }
    }
    deps.set(a.id, set);
  }
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: ActionDef[] = [];
  const cycles: string[][] = [];

  function visit(id: string, path: string[]): void {
    if (visited.has(id)) return;
    if (visiting.has(id)) {
      const start = path.indexOf(id);
      cycles.push(path.slice(start).concat(id));
      return;
    }
    visiting.add(id);
    for (const dep of deps.get(id) ?? new Set()) {
      visit(dep, [...path, id]);
    }
    visiting.delete(id);
    visited.add(id);
    const a = byId.get(id);
    if (a) ordered.push(a);
  }

  for (const a of actions) visit(a.id, []);

  if (cycles.length > 0) {
    const inCycle = new Set<string>(cycles.flat());
    return {
      ordered: ordered.filter((a) => !inCycle.has(a.id)),
      cycles,
    };
  }
  return { ordered, cycles: [] };
}

function describeAnchor(a: Anchor): string {
  switch (a.kind) {
    case 'last-frost':
    case 'first-frost':
    case 'today':
      return a.kind;
    case 'absolute':
      return `absolute(${a.date})`;
    case 'action':
      return `action(${a.actionId})`;
  }
}

/** Returns the later of two ISO date strings; if current is null, returns candidate. */
function maxDate(current: string | null, candidate: string): string {
  return current === null || candidate > current ? candidate : current;
}

/** Returns the earlier of two ISO date strings; if current is null, returns candidate. */
function minDate(current: string | null, candidate: string): string {
  return current === null || candidate < current ? candidate : current;
}
