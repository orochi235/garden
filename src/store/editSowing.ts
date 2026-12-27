import type { Plan, PlanEntry } from '@eric/planner';
import { entryFor } from '../model/planLinks';
import { useGardenStore } from './gardenStore';
import { usePlanStore } from './planStore';

type EntryPatch = Parameters<ReturnType<typeof usePlanStore.getState>['updateEntry']>[2];

/**
 * Changes an entry of the current plan. A seedling linked to no entry belongs to the first that is
 * started indoors, so a new method could move it to another. It is linked to the one it was in, as one
 * undo step. A link to an entry in another plan is left alone.
 */
export function editSowing(plan: Plan, entry: PlanEntry, patch: EntryPatch): void {
  const { plans, updateEntry } = usePlanStore.getState();
  const patched = {
    ...plan,
    entries: plan.entries.map((e) => (e.id === entry.id ? { ...e, ...patch } : e)),
  };
  const linkable = new Set(plans.flatMap((p) => p.entries.map((e) => e.id)));
  const { garden, linkPlants } = useGardenStore.getState();
  const moved = new Map<string, string[]>();
  for (const { id, cultivarId, planEntryId } of garden.nursery.seedlings) {
    if (cultivarId !== entry.cultivarId || (planEntryId && linkable.has(planEntryId))) continue;
    const seedling = { cultivarId, stage: 'seedling', planEntryId } as const;
    const was = entryFor(seedling, plan)?.id;
    if (!was || entryFor(seedling, patched)?.id === was) continue;
    moved.set(was, [...(moved.get(was) ?? []), id]);
  }
  for (const [entryId, ids] of moved) linkPlants(ids, entryId);
  updateEntry(plan.id, entry.id, patch);
}
