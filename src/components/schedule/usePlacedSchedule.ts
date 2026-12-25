import { createPlan } from '@eric/planner';
import { useMemo } from 'react';
import { getCultivar } from '../../model/cultivars';
import { schedulePlacedPlants } from '../../model/placedPlantSchedule';
import { useCurrentPlan } from '../../store/planStore';
import { todayIso } from './calendar/calendarLayout';
import type { SchedulePlantInput } from './ScheduleView';

// Stands in until there is a plan. With no climate or entries, its year dates nothing.
const NO_PLAN = createPlan({ id: 'none', name: 'none', year: 2000 });

/** Placed plants scheduled by the current season plan, and what a view says about the rest. */
export function usePlacedSchedule(plants: SchedulePlantInput[]) {
  const plan = useCurrentPlan();
  const today = todayIso();
  const { schedule, needsDate, noTiming } = useMemo(
    () => schedulePlacedPlants(plants, plan ?? NO_PLAN, today),
    [plants, plan, today],
  );
  const skippedIds = new Set([...needsDate, ...noTiming]);
  // By name, once each: a tray can hold dozens of one cultivar.
  const skipped = [
    ...new Set(
      plants
        .filter((p) => skippedIds.has(p.id))
        .map((p) => p.label || (getCultivar(p.cultivarId)?.name ?? p.cultivarId)),
    ),
  ];
  const { frostPattern, lastFrost } = (plan ?? NO_PLAN).climate;
  return {
    schedule,
    skipped,
    needsFrostDates: frostPattern === 'seasonal' && !lastFrost,
    year: plan?.year,
    today,
  };
}
