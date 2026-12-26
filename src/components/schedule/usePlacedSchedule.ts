import { createPlan } from '@eric/planner';
import { useMemo } from 'react';
import { findCultivar } from '../../model/collection';
import { schedulePlacedPlants } from '../../model/placedPlantSchedule';
import { useGardenStore } from '../../store/gardenStore';
import { useCurrentPlan } from '../../store/planStore';
import { todayIso } from './calendar/calendarLayout';
import type { PlacedNotes } from './ScheduleNotes';
import type { SchedulePlantInput } from './ScheduleView';

// Stands in until there is a plan. With no climate or entries, its year dates nothing.
const NO_PLAN = createPlan({ id: 'none', name: 'none', year: 2000 });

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
  const { frostPattern, lastFrost, zone } = plan.climate;
  return {
    schedule,
    notes: {
      needsFrostDates: frostPattern === 'seasonal' && !lastFrost,
      flagged: [...flagged].map(([flag, ids]) => ({ flag, names: namesOf(ids) })),
      zone,
      skipped: namesOf([...needsDate, ...noTiming]),
    } satisfies PlacedNotes,
    /** The current plan, or an empty one that dates nothing. */
    plan,
    year: current?.year,
    today,
  };
}
