import { addOffset, estimateOut, type Plan, timingFor } from '@eric/planner';
import { type Collection, findCultivar } from './collection';
import { outdoorStep, planPlant } from './placedPlantSchedule';
import { entryFor, entryMethod } from './planLinks';
import type { Garden, Planting } from './types';

/**
 * The days a plant is in the ground, as ISO dates: from `from` up to `to`, the day it comes out. With
 * no `from` nothing says when it goes in, so it counts as always there, and with no `to` it stays.
 */
export interface GroundTime {
  from: string | null;
  to: string | null;
  /** Whether `to` is an estimate, and not the gardener's own date. */
  estimated: boolean;
  /** How an estimate was counted: "11 weeks after sowing". */
  basis?: string;
}

type Dated = Pick<Planting, 'cultivarId' | 'planEntryId' | 'plantedOn' | 'outOn'>;

export const ALWAYS: GroundTime = { from: null, to: null, estimated: false };

const dayAfter = (day: string) => addOffset(day, { amount: 1, unit: 'days' });

/** A planted plant has dates of its own, and a planned one its plan entry's. Estimates need a plan. */
export function timeFor(
  plant: Dated,
  plan: Plan | null,
  today: string,
  collection?: Collection,
): GroundTime {
  const { cultivarId, planEntryId, plantedOn: from, outOn } = plant;
  if (from && outOn) {
    // One that came out the day it was planted was there that day.
    return { from, to: outOn > from ? outOn : dayAfter(from), estimated: false };
  }
  const stage = from ? 'planted' : 'planned';
  const entry = plan ? entryFor({ cultivarId, stage, planEntryId }, plan) : undefined;
  if (!from) {
    const planned =
      plan && planPlant({ id: '', cultivarId, stage }, entry, plan, today, collection);
    const step = planned && outdoorStep(planned);
    if (!step) return ALWAYS;
    const { date, basis, byHand = false } = planned.out ?? {};
    return { from: step.date, to: date ?? null, estimated: !!date && !byHand, basis };
  }
  const cropId = findCultivar(collection, cultivarId)?.speciesId ?? entry?.cropId;
  const crop = cropId ? timingFor(cropId, cultivarId) : undefined;
  const method = entry ? entryMethod(entry) : crop?.defaultMethod;
  const out = plan && method && estimateOut(crop, method, from, plan.climate);
  return { from, to: out?.date ?? null, estimated: !!out, basis: out?.basis };
}

/** Every planting's time in the ground, by id, worked out once for those that are alike. */
export function groundTimes(
  garden: Pick<Garden, 'plantings' | 'collection'>,
  plan: Plan | null,
  today: string,
): Map<string, GroundTime> {
  const alike = new Map<string, GroundTime>();
  return new Map(
    garden.plantings.map((p) => {
      const kind = JSON.stringify([p.cultivarId, p.planEntryId, p.plantedOn, p.outOn]);
      const time = alike.get(kind) ?? timeFor(p, plan, today, garden.collection);
      alike.set(kind, time);
      return [p.id, time];
    }),
  );
}

type Span = Pick<GroundTime, 'from' | 'to'>;

const startsBefore = (a: Span, b: Span) => !a.from || !b.to || a.from < b.to;

/** Whether two plants are ever in the ground together. One may go in the day the other comes out. */
export const overlaps = (a: Span, b: Span) => startsBefore(a, b) && startsBefore(b, a);

export const isInGround = (time: Span, day: string) =>
  overlaps(time, { from: day, to: dayAfter(day) });

export interface Season {
  from: string;
  /** The day after its last. */
  to: string;
}

/** The plan's twelve months, from January, or in the south from July. With no plan, this year. */
export function seasonOf(plan: Plan | null, today: string): Season {
  const year = plan?.year ?? Number(today.slice(0, 4));
  const start = plan?.climate.hemisphere === 'south' ? '07-01' : '01-01';
  return { from: `${year}-${start}`, to: `${year + 1}-${start}` };
}

/** The day out of the ground that a plant takes from its plan entry as it is planted, if that is later. */
export function outDateFor(plant: Dated, plan: Plan | null, plantedOn: string): string | undefined {
  const entry = plan && entryFor({ ...plant, stage: 'planted' }, plan);
  return entry?.outDate && entry.outDate > plantedOn ? entry.outDate : undefined;
}
