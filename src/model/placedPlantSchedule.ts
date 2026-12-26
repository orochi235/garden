import {
  type EntryFlag,
  type Plan,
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

/**
 * The schedule for plants already in the garden and trays, by the same rules as
 * the season plan's crops. A plant takes the method and date of its plan entry,
 * except that a seedling is always started indoors. One with no `stage` is planned.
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
    const cultivar = findCultivar(collection, cultivarId);
    if (!cultivar) {
      noTiming.push(id);
      return [];
    }
    const entry = entryFor({ cultivarId, stage, planEntryId }, plan);
    const indoors = stage === 'seedling';
    const result = planEntry(
      {
        id,
        cultivarId,
        cropId: cultivar.speciesId,
        method: indoors ? 'indoors' : entry?.method,
        outdoorDate: entry?.outdoorDate,
      },
      {
        climate: plan.climate,
        year: plan.year,
        orderLeadWeeks: plan.orderLeadWeeks,
        today,
        timingFor: indoors ? indoorTimingFor : timingFor,
      },
    );
    for (const flag of result.flags) {
      if (flag === 'needs-date') needsDate.push(id);
      else if (flag === 'no-timing') noTiming.push(id);
      else flagged.set(flag, [...(flagged.get(flag) ?? []), id]);
    }
    return [result];
  });
  return { schedule: toSchedule(planned), needsDate, noTiming, flagged };
}
