import { type Climate, createPlan } from '@eric/planner';
import { useMemo } from 'react';
import { findCultivar } from '../../model/collection';
import { schedulePlacedPlants } from '../../model/placedPlantSchedule';
import { useGardenStore } from '../../store/gardenStore';
import { useCurrentPlan } from '../../store/planStore';
import { todayIso } from './calendar/calendarLayout';
import type { PlacedNotes } from './ScheduleNotes';
import type { SchedulePlantInput } from './ScheduleView';

/** Stands in until there is a plan. With no climate or entries, its year dates nothing. */
export const NO_PLAN = createPlan({ id: 'none', name: 'none', year: 2000 });

/** Whether dates wait on a last frost that hasn't been given. */
export const needsFrostDates = ({ frostPattern, lastFrost }: Climate) =>
  frostPattern === 'seasonal' && !lastFrost;

/** Placed plants scheduled by the current season plan, and what a view says about the rest. */
export function usePlacedSchedule(plants: SchedulePlantInput[]) {
  const current = useCurrentPlan();
  const plan = current ?? NO_PLAN;
  const collection = useGardenStore((s) => s.garden.collection);
  const today = todayIso();
  const { schedule, needsDate, noTiming, flagged } = useMemo(
    () => schedulePlacedPlants(plants, plan, today, collection),
    [plants, plan, today, collection],
  );
  // Once each: a garden can hold dozens of one cultivar.
  const namesOf = (ids: string[]) => {
    const wanted = new Set(ids);
    return [
      ...new Set(
        plants
          .filter((p) => wanted.has(p.id))
          .map((p) => p.label || (findCultivar(collection, p.cultivarId)?.name ?? p.cultivarId)),
      ),
    ];
  };
  return {
    schedule,
    notes: {
      needsFrostDates: needsFrostDates(plan.climate),
      flagged: [...flagged].map(([flag, ids]) => ({ flag, names: namesOf(ids) })),
      zone: plan.climate.zone,
      skipped: namesOf([...needsDate, ...noTiming]),
    } satisfies PlacedNotes,
    /** The current plan, or an empty one that dates nothing. */
    plan,
    year: current?.year,
    today,
  };
}
