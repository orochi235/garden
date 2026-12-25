import {
  type EntryFlag,
  type Plan,
  planEntry,
  type Schedule,
  timingFor,
  toSchedule,
} from '@eric/planner';
import { type Collection, findCultivar } from './collection';

/**
 * The schedule for plants already in the garden and trays, by the same rules as
 * the season plan's crops. A plant takes the method and date of the plan's first
 * entry for its cultivar. The ids of plants with no steps come back in
 * `needsDate` or `noTiming`, and those with any other of the plan's flags in `flagged`.
 */
export function schedulePlacedPlants(
  plants: { id: string; cultivarId: string }[],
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
  const planned = plants.flatMap(({ id, cultivarId }) => {
    const cultivar = findCultivar(collection, cultivarId);
    if (!cultivar) {
      noTiming.push(id);
      return [];
    }
    const match = plan.entries.find((e) => e.cultivarId === cultivarId);
    const result = planEntry(
      {
        id,
        cultivarId,
        cropId: cultivar.speciesId,
        method: match?.method,
        outdoorDate: match?.outdoorDate,
      },
      {
        climate: plan.climate,
        year: plan.year,
        orderLeadWeeks: plan.orderLeadWeeks,
        today,
        timingFor,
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
