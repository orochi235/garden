import type { Plan } from '@eric/planner';
import { todayIso } from '../components/schedule/calendar/calendarLayout';
import { placeNear, plantableParents } from '../model/bedSpace';
import {
  type GroundTime,
  groundTimes,
  isInGround,
  overlaps,
  type Season,
  seasonOf,
  timeFor,
} from '../model/groundTime';
import type { Garden, Planting } from '../model/types';
import { remember } from '../utils/remember';
import { currentPlan } from './planStore';
import { useUiStore } from './uiStore';

/** When the plants are in the ground, and which of them the garden view shows. */
export interface GroundView {
  times: Map<string, GroundTime>;
  season: Season;
  /** Those in the ground on the date chosen, or for the whole season, in it, today, or still planned. */
  shown: Planting[];
  hidden: Planting[];
  /** False only for a plant that is hidden. */
  isShown(id: string): boolean;
  /** Whether the whole season shows it, or for a plant that isn't in the garden, true. */
  isInSeason(id: string): boolean;
  /** Whether no other plant shown in its bed is ever in the ground with it. */
  isAlone(plant: Planting): boolean;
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
    const isKept = new Set(kept);
    const timeOf = (p: Planting) => times.get(p.id)!;
    // One still planned is this season's, though its days can fall just outside it, as garlic's may.
    const inSeason = (p: Planting) =>
      !p.plantedOn || overlaps(timeOf(p), season) || isInGround(timeOf(p), today);
    const isIn = (p: Planting) => (date ? isInGround(timeOf(p), date) : inSeason(p));
    const outOfSeason = new Set(plantings.filter((p) => !inSeason(p)).map((p) => p.id));
    const shown = plantings.filter((p) => isIn(p) || isKept.has(p.id));
    const showing = new Set(shown.map((p) => p.id));
    const hidden = plantings.filter((p) => !showing.has(p.id));
    const hiding = new Set(hidden.map((p) => p.id));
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
      hidden,
      isShown: (id) => !hiding.has(id),
      isInSeason: (id) => !outOfSeason.has(id),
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

/** When a plant that isn't in the garden yet would be in the ground. */
export const timeOfNew = (
  garden: Pick<Garden, 'collection'>,
  plant: Parameters<typeof timeFor>[0],
): GroundTime => timeFor(plant, currentPlan(), todayIso(), garden.collection);

/** Where a plant that isn't in the garden yet goes, put where it says it is, as `placeNear` has it. */
export function placeFor(garden: Garden, plant: Planting): Pick<Planting, 'x' | 'y'> {
  const parent = plantableParents(garden).find((p) => p.id === plant.parentId);
  if (!parent) return plant;
  const { x, y } = plant;
  const time = { of: groundViewOf(garden).times, own: timeOfNew(garden, plant) };
  return placeNear(parent, garden.plantings, plant.cultivarId, { x, y }, time);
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
