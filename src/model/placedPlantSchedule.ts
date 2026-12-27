import {
  type EntryFlag,
  type Plan,
  type PlanEntry,
  type PlannedEntry,
  type PlannedStep,
  planEntry,
  type Schedule,
  type TimingLookup,
  timingFor,
  toSchedule,
} from '@eric/planner';
import { type Collection, findCultivar } from './collection';
import { entryFor, type Stage } from './planLinks';

/** Finds no timing for a crop that can't be started indoors, rather than let its default stand in. */
const indoorTimingFor: TimingLookup = (cropId, cultivarId) => {
  const crop = timingFor(cropId, cultivarId);
  return crop?.methods.indoors && crop;
};

const OUTDOOR_STEPS = ['transplant', 'sow-outdoors', 'plant-out'];

/** The step that puts a crop in the ground. */
export const outdoorStep = ({ steps }: PlannedEntry): PlannedStep | undefined =>
  steps.find((s) => OUTDOOR_STEPS.includes(s.actionId));

/**
 * One plant's steps, under its own id: by the date and method of its plan entry, if it has one, except
 * that a seedling is always started indoors. Nothing if the cultivar is unknown and has no entry.
 */
export function planPlant(
  { id, cultivarId, stage }: { id: string; cultivarId: string; stage: Stage },
  entry: PlanEntry | undefined,
  plan: Plan,
  today: string,
  collection?: Collection,
): PlannedEntry | undefined {
  const cropId = findCultivar(collection, cultivarId)?.speciesId ?? entry?.cropId;
  if (!cropId) return undefined;
  const indoors = stage === 'seedling';
  return planEntry(
    {
      id,
      cultivarId,
      cropId,
      method: indoors ? 'indoors' : entry?.method,
      outdoorDate: entry?.outdoorDate,
      outDate: entry?.outDate,
      orderedOn: entry?.orderedOn,
    },
    {
      climate: plan.climate,
      year: plan.year,
      orderLeadWeeks: plan.orderLeadWeeks,
      today,
      timingFor: indoors ? indoorTimingFor : timingFor,
    },
  );
}

/**
 * The schedule for plants already in the garden and trays, by the same rules as
 * the season plan's crops. A plant with no `stage` is planned.
 * The ids of plants with no steps come back in `needsDate` or `noTiming`, and those
 * with any other of the plan's flags in `flagged`.
 */
export function schedulePlacedPlants(
  plants: { id: string; cultivarId: string; stage?: Stage; planEntryId?: string }[],
  plan: Plan,
  today: string,
  collection?: Collection,
): {
  schedule: Schedule;
  needsDate: string[];
  noTiming: string[];
  flagged: Map<EntryFlag, string[]>;
} {
  const needsDate: string[] = [];
  const noTiming: string[] = [];
  const flagged = new Map<EntryFlag, string[]>();
  const planned = plants.flatMap(({ id, cultivarId, stage = 'planned', planEntryId }) => {
    const entry = entryFor({ cultivarId, stage, planEntryId }, plan);
    const result = planPlant({ id, cultivarId, stage }, entry, plan, today, collection);
    if (!result) {
      noTiming.push(id);
      return [];
    }
    for (const flag of result.flags) {
      if (flag === 'needs-date') needsDate.push(id);
      else if (flag === 'no-timing') noTiming.push(id);
      else {
        const ids = flagged.get(flag);
        if (ids) ids.push(id);
        else flagged.set(flag, [id]);
      }
    }
    return [result];
  });
  return { schedule: toSchedule(planned), needsDate, noTiming, flagged };
}
