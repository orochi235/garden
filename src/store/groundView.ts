import type { GroundTime } from '../model/groundTime';
import { type GroundView, groundViewOf } from './gardenGround';

export type { GroundView };

import { useGardenStore } from './gardenStore';
import { useCurrentPlan, usePlanStore } from './planStore';
import { useUiStore } from './uiStore';

const view = (kept?: string[]) => groundViewOf(useGardenStore.getState().garden, kept);

export const groundView = (): GroundView => view();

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
