import type { Plan } from '@eric/planner';
import { todayIso } from '../components/schedule/calendar/calendarLayout';
import {
  type GroundTime,
  groundTimes,
  isInGround,
  overlaps,
  type Season,
  seasonOf,
} from '../model/groundTime';
import type { Garden, Planting } from '../model/types';
import { currentPlan } from './planStore';
import { useUiStore } from './uiStore';

/** When the plants are in the ground, and which of them the garden view shows. */
export interface GroundView {
  times: Map<string, GroundTime>;
  season: Season;
  /** Those in the ground on the date chosen, or for the whole season, in it or today. */
  shown: Planting[];
  /** False only for a plant that is hidden. */
  isShown(id: string): boolean;
  /** Whether the whole season shows it, or for a plant that isn't in the garden, true. */
  isInSeason(id: string): boolean;
  /** Whether no other plant shown in its bed is ever in the ground with it. */
  isAlone(plant: Planting): boolean;
}

/** `make`, with its last result kept for as long as it is asked for the same. */
function remember<A extends unknown[], R>(make: (...args: A) => R): (...args: A) => R {
  let last: { args: A; result: R } | undefined;
  return (...args) => {
    if (!last?.args.every((arg, i) => arg === args[i])) last = { args, result: make(...args) };
    return last.result;
  };
}

const timesOf = remember(
  (
    plantings: Garden['plantings'],
    collection: Garden['collection'],
    plan: Plan | null,
    today: string,
  ) => groundTimes({ plantings, collection }, plan, today),
);

const viewOf = remember(
  (
    plantings: Planting[],
    times: Map<string, GroundTime>,
    plan: Plan | null,
    date: string | null,
    kept: string[],
    today: string,
  ): GroundView => {
    const season = seasonOf(plan, today);
    const inSeason = (time: GroundTime) => overlaps(time, season) || isInGround(time, today);
    const isIn = (time: GroundTime) => (date ? isInGround(time, date) : inSeason(time));
    const isKept = new Set(kept);
    const timeOf = (p: Planting) => times.get(p.id)!;
    const shown = plantings.filter((p) => isIn(timeOf(p)) || isKept.has(p.id));
    const showing = new Set(shown.map((p) => p.id));
    const hidden = new Set(plantings.filter((p) => !showing.has(p.id)).map((p) => p.id));
    const inBed = new Map<string, Planting[]>();
    for (const p of shown) {
      const plants = inBed.get(p.parentId);
      if (plants) plants.push(p);
      else inBed.set(p.parentId, [p]);
    }
    return {
      times,
      season,
      shown,
      isShown: (id) => !hidden.has(id),
      isInSeason: (id) => {
        const time = times.get(id);
        return !time || inSeason(time);
      },
      isAlone: (plant) =>
        !inBed
          .get(plant.parentId)
          ?.some((p) => p.id !== plant.id && overlaps(timeOf(p), timeOf(plant))),
    };
  },
);

/**
 * What the garden view shows of `garden`, with the plants `kept` in sight whatever their days. Apart
 * from `groundView`, so that the garden store can ask too.
 */
export function groundViewOf(
  garden: Pick<Garden, 'plantings' | 'collection'>,
  kept: string[] = useUiStore.getState().keptShown,
): GroundView {
  const plan = currentPlan();
  const today = todayIso();
  const times = timesOf(garden.plantings, garden.collection, plan, today);
  return viewOf(garden.plantings, times, plan, useUiStore.getState().gardenDate, kept, today);
}

/**
 * Brings plants into sight when any is hidden: with the whole season, or if that shows none of them,
 * on the first day of the first.
 */
export function revealPlants(garden: Garden, ids: string[]): void {
  if (ids.every(groundViewOf(garden).isShown)) return;
  const { setGardenDate } = useUiStore.getState();
  setGardenDate(null);
  const { isShown, times } = groundViewOf(garden);
  if (ids.some(isShown)) return;
  const [first] = ids.flatMap((id) => times.get(id)?.from ?? []).sort();
  if (first) setGardenDate(first);
}
