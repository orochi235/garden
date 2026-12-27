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
import { useGardenStore } from './gardenStore';
import { currentPlan, useCurrentPlan, usePlanStore } from './planStore';
import { useUiStore } from './uiStore';

/** When the plants are in the ground, and which of them the garden view shows. */
export interface GroundView {
  times: Map<string, GroundTime>;
  season: Season;
  /** Those in the ground on the date chosen, or for the whole season, in it or today. */
  shown: Planting[];
  /** False only for a plant that is hidden. */
  isShown(id: string): boolean;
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
    const isIn = (time: GroundTime) =>
      date ? isInGround(time, date) : overlaps(time, season) || isInGround(time, today);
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
      isAlone: (plant) =>
        !inBed
          .get(plant.parentId)
          ?.some((p) => p.id !== plant.id && overlaps(timeOf(p), timeOf(plant))),
    };
  },
);

function view(kept: string[]): GroundView {
  const { garden } = useGardenStore.getState();
  const plan = currentPlan();
  const today = todayIso();
  const times = timesOf(garden.plantings, garden.collection, plan, today);
  return viewOf(garden.plantings, times, plan, useUiStore.getState().gardenDate, kept, today);
}

export const groundView = (): GroundView => view(useUiStore.getState().keptShown);

export function useGroundView(): GroundView {
  useGardenStore((s) => s.garden.plantings);
  useGardenStore((s) => s.garden.collection);
  useCurrentPlan();
  useUiStore((s) => s.gardenDate);
  useUiStore((s) => s.keptShown);
  return groundView();
}

/** The days that something goes in or comes out, in order. */
export function changeDays(times: Iterable<GroundTime>): string[] {
  const days = new Set<string>();
  for (const { from, to } of times) {
    if (from) days.add(from);
    if (to) days.add(to);
  }
  return [...days].sort();
}

/** Drops what is hidden from the selection, as another date or plan does. */
function dropHidden(): void {
  const { selectedIds, keptShown } = useUiStore.getState();
  const left = selectedIds.filter(view([]).isShown);
  if (keptShown.length > 0) useUiStore.setState({ keptShown: [] });
  if (left.length < selectedIds.length) useUiStore.getState().setSelection(left);
}

/** Keeps the selected plants in sight when a change to their dates would hide them. */
function keepSelected(): void {
  const { selectedIds, keptShown } = useUiStore.getState();
  if (selectedIds.length === 0 && keptShown.length === 0) return;
  const { isShown } = view([]);
  const kept = selectedIds.filter((id) => !isShown(id));
  if (kept.length !== keptShown.length || kept.some((id, i) => id !== keptShown[i])) {
    useUiStore.setState({ keptShown: kept });
  }
}

useUiStore.subscribe((state, before) => {
  if (state.gardenDate !== before.gardenDate) dropHidden();
  else if (state.selectedIds !== before.selectedIds && state.keptShown.length > 0) {
    const kept = state.keptShown.filter((id) => state.selectedIds.includes(id));
    if (kept.length < state.keptShown.length) useUiStore.setState({ keptShown: kept });
  }
});
useGardenStore.subscribe((state, before) => {
  if (state.garden.plantings !== before.garden.plantings) keepSelected();
});
usePlanStore.subscribe((state, before) => {
  if (state.currentPlanId !== before.currentPlanId) dropHidden();
  else if (state.plans !== before.plans) keepSelected();
});
