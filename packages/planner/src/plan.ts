import { isZone } from './climate';
import { addOffset, isDate, isMonthDay } from './dates';
import type { Climate, Method, Plan, PlanEntry } from './types';

export const EMPTY_CLIMATE: Climate = Object.freeze({
  source: 'typed',
  hemisphere: 'north',
  zone: null,
  lastFrost: null,
  firstFrost: null,
  frostPattern: 'seasonal',
});

const DEFAULT_ORDER_LEAD_WEEKS = 3;
const MAX_ORDER_LEAD_WEEKS = 26;

export class PlanFormatError extends Error {}

/** The plan may be sound, but only a newer version can read it. */
export class NewerPlanError extends PlanFormatError {}

/** The year of the spring someone planning on `today` most likely means. */
export function defaultPlanYear(today: string, hemisphere: Climate['hemisphere']): number {
  const [year, month] = today.split('-').map(Number);
  const nextYearFrom = hemisphere === 'south' ? 12 : 7;
  return month < nextYearFrom ? year : year + 1;
}

export function createPlan({
  id,
  name,
  year,
  climate = EMPTY_CLIMATE,
}: {
  id: string;
  name: string;
  year: number;
  climate?: Climate;
}): Plan {
  return {
    id,
    version: 1,
    name,
    year: planYear(year),
    climate: { ...climate },
    orderLeadWeeks: DEFAULT_ORDER_LEAD_WEEKS,
    entries: [],
  };
}

/**
 * The year for `plan` when its garden changes to `hemisphere`: that hemisphere's default, unless the
 * gardener chose the plan's year or a crop has a date of their own. A year that isn't the old
 * hemisphere's default counts as chosen, since plans saved before `yearChosen` existed don't say.
 */
export function yearForHemisphere(
  plan: Plan,
  hemisphere: Climate['hemisphere'],
  today: string,
): Pick<Plan, 'year' | 'yearChosen'> {
  const { year, yearChosen, climate, entries } = plan;
  if (yearChosen) return { year, yearChosen };
  if (hemisphere === climate.hemisphere) return { year };
  if (year !== defaultPlanYear(today, climate.hemisphere)) return { year, yearChosen: true };
  if (entries.some((entry) => entry.outdoorDate)) return { year };
  return { year: defaultPlanYear(today, hemisphere) };
}

/** The same plan moved to `year`, with date overrides shifted by as many years. */
export function setPlanYear(plan: Plan, year: number): Plan {
  const shift = { amount: (year - plan.year) * 12, unit: 'months' } as const;
  return {
    ...plan,
    year: planYear(year),
    climate: { ...plan.climate },
    entries: plan.entries.map((entry) =>
      entry.outdoorDate
        ? { ...entry, outdoorDate: addOffset(entry.outdoorDate, shift) }
        : { ...entry },
    ),
  };
}

/** A new plan for `year` with the same climate, crops, and methods, no date overrides, and nothing ordered. */
export function copyPlanToYear(plan: Plan, year: number, newId: () => string): Plan {
  return {
    ...plan,
    id: newId(),
    name: plan.name.replaceAll(String(plan.year), String(year)),
    year: planYear(year),
    yearChosen: true,
    climate: { ...plan.climate },
    // Entry ids stay, so plants linked to a sowing stay linked to it.
    entries: plan.entries.map(({ outdoorDate: _, outDate: __, orderedOn: ___, ...entry }) => entry),
  };
}

export function serializePlan(plan: Plan): string {
  return JSON.stringify(plan, null, 2);
}

export function parsePlan(json: string): Plan {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (cause) {
    throw new PlanFormatError('This file is not a plan: it is not valid JSON.', { cause });
  }
  return validatePlan(value);
}

/** Checks every known field, and returns a fresh plan holding only those. */
export function validatePlan(value: unknown): Plan {
  const plan = record(value, 'plan');
  if (typeof plan.version === 'number' && plan.version > 1) {
    throw new NewerPlanError('This plan was saved by a newer version of Garden Planner.');
  }
  if (!Array.isArray(plan.entries)) invalid('entries');
  const valid: Plan = {
    id: id(plan.id, 'id'),
    version: oneOf(plan.version, [1], 'version'),
    name: string(plan.name, 'name'),
    year: planYear(plan.year),
    climate: validateClimate(plan.climate),
    orderLeadWeeks: orderLead(plan.orderLeadWeeks),
    entries: withUniqueIds(plan.entries.map(validateEntry)),
  };
  if (plan.yearChosen !== undefined) {
    valid.yearChosen = oneOf(plan.yearChosen, [true], 'yearChosen');
  }
  return valid;
}

/**
 * Entries with each repeat of an id given a new one. Files with repeats used to be accepted, and
 * may be saved in a browser, so they have to load.
 */
function withUniqueIds(entries: PlanEntry[]): PlanEntry[] {
  const all = new Set(entries.map((entry) => entry.id));
  const seen = new Set<string>();
  return entries.map((entry) => {
    let { id } = entry;
    if (seen.has(id)) {
      let n = 2;
      while (all.has(`${entry.id}-${n}`)) n++;
      id = `${entry.id}-${n}`;
      all.add(id);
    }
    seen.add(id);
    return { ...entry, id };
  });
}

function validateEntry(value: unknown, index: number): PlanEntry {
  const at = `entries[${index}]`;
  const entry = record(value, at);
  const valid: PlanEntry = {
    id: id(entry.id, `${at}.id`),
    cultivarId: id(entry.cultivarId, `${at}.cultivarId`),
    cropId: id(entry.cropId, `${at}.cropId`),
  };
  if (entry.method !== undefined) {
    const methods: Method[] = ['indoors', 'direct', 'plant'];
    valid.method = oneOf(entry.method, methods, `${at}.method`);
  }
  for (const field of ['outdoorDate', 'outDate', 'orderedOn'] as const) {
    if (entry[field] === undefined) continue;
    const date = string(entry[field], `${at}.${field}`);
    if (!isDate(date)) invalid(`${at}.${field}`);
    valid[field] = date;
  }
  return valid;
}

function validateClimate(value: unknown): Climate {
  const climate = record(value, 'climate');
  const valid: Climate = {
    source: oneOf(climate.source, ['location', 'zone', 'typed'], 'climate.source'),
    hemisphere: oneOf(climate.hemisphere, ['north', 'south'], 'climate.hemisphere'),
    zone: zone(climate.zone),
    lastFrost: frostDate(climate.lastFrost, 'climate.lastFrost'),
    firstFrost: frostDate(climate.firstFrost, 'climate.firstFrost'),
    frostPattern: oneOf(
      climate.frostPattern,
      ['seasonal', 'frost-free', 'any-month'],
      'climate.frostPattern',
    ),
  };
  if (climate.placeLabel !== undefined) {
    valid.placeLabel = string(climate.placeLabel, 'climate.placeLabel');
  }
  // Only a seasonal climate has frost dates. As when one is typed in the form, the dates win: a
  // file that disagrees used to be accepted, and may be saved in a browser.
  if (valid.lastFrost || valid.firstFrost) valid.frostPattern = 'seasonal';
  return valid;
}

function invalid(field: string): never {
  throw new PlanFormatError(`This plan is damaged: "${field}" is missing or wrong.`);
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) invalid(field);
  return value as Record<string, unknown>;
}

function string(value: unknown, field: string): string {
  if (typeof value !== 'string') invalid(field);
  return value;
}

function id(value: unknown, field: string): string {
  return string(value, field) || invalid(field);
}

function oneOf<T>(value: unknown, allowed: readonly T[], field: string): T {
  if (!allowed.includes(value as T)) invalid(field);
  return value as T;
}

/** Four digits, with room for the years either side that frost dates can fall in. */
function planYear(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1001 || value > 9998) {
    invalid('year');
  }
  return value;
}

function orderLead(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > MAX_ORDER_LEAD_WEEKS
  ) {
    invalid('orderLeadWeeks');
  }
  return value;
}

function zone(value: unknown): string | null {
  if (value === null) return null;
  const text = string(value, 'climate.zone');
  if (!isZone(text)) invalid('climate.zone');
  return text;
}

function frostDate(value: unknown, field: string): string | null {
  if (value === null) return null;
  const text = string(value, field);
  if (!isMonthDay(text)) invalid(field);
  return text;
}
