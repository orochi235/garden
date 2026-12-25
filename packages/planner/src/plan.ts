import { addOffset } from './dates';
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
    year,
    climate: { ...climate },
    orderLeadWeeks: DEFAULT_ORDER_LEAD_WEEKS,
    entries: [],
  };
}

/**
 * The year `plan` should move to when its garden changes to `hemisphere`: that hemisphere's default,
 * if the plan was still on its old one's and no crop has a date of the gardener's own.
 */
export function yearForHemisphere(
  plan: Plan,
  hemisphere: Climate['hemisphere'],
  today: string,
): number {
  const was = plan.climate.hemisphere;
  const untouched =
    hemisphere !== was &&
    plan.year === defaultPlanYear(today, was) &&
    !plan.entries.some((entry) => entry.outdoorDate);
  return untouched ? defaultPlanYear(today, hemisphere) : plan.year;
}

/** The same plan moved to `year`, with date overrides shifted by as many years. */
export function setPlanYear(plan: Plan, year: number): Plan {
  const shift = { amount: (year - plan.year) * 12, unit: 'months' } as const;
  return {
    ...plan,
    year,
    climate: { ...plan.climate },
    entries: plan.entries.map((entry) =>
      entry.outdoorDate
        ? { ...entry, outdoorDate: addOffset(entry.outdoorDate, shift) }
        : { ...entry },
    ),
  };
}

/** A new plan for `year` with the same climate, crops, and methods, and no date overrides. */
export function copyPlanToYear(plan: Plan, year: number, newId: () => string): Plan {
  return {
    ...plan,
    id: newId(),
    name: plan.name.replaceAll(String(plan.year), String(year)),
    year,
    climate: { ...plan.climate },
    entries: plan.entries.map(({ outdoorDate: _, ...entry }) => ({ ...entry, id: newId() })),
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
    throw new PlanFormatError('This plan was saved by a newer version of eric.');
  }
  if (!Array.isArray(plan.entries)) invalid('entries');
  return {
    id: id(plan.id, 'id'),
    version: oneOf(plan.version, [1], 'version'),
    name: string(plan.name, 'name'),
    year: planYear(plan.year),
    climate: validateClimate(plan.climate),
    orderLeadWeeks: orderLead(plan.orderLeadWeeks),
    entries: plan.entries.map(validateEntry),
  };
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
  if (entry.outdoorDate !== undefined) {
    const date = string(entry.outdoorDate, `${at}.outdoorDate`);
    if (!isDate(date)) invalid(`${at}.outdoorDate`);
    valid.outdoorDate = date;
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

/** A USDA zone, '1' to '13', with or without its half. */
function zone(value: unknown): string | null {
  if (value === null) return null;
  const text = string(value, 'climate.zone');
  if (!/^([1-9]|1[0-3])[ab]?$/.test(text)) invalid('climate.zone');
  return text;
}

function frostDate(value: unknown, field: string): string | null {
  if (value === null) return null;
  const text = string(value, field);
  // 2028 is a leap year, so 02-29 passes.
  if (!isDate(`2028-${text}`)) invalid(field);
  return text;
}

/** A real calendar date written YYYY-MM-DD. */
function isDate(text: string): boolean {
  // An impossible date rolls over to another one, so it doesn't come back unchanged.
  return (
    /^[1-9]\d{3}-\d{2}-\d{2}$/.test(text) && addOffset(text, { amount: 0, unit: 'days' }) === text
  );
}
