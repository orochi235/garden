import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { expandToGroups } from '../../utils/groups';
import { withoutObjects } from './removeObjects';

/**
 * Copies the selection through `copy`, then removes the originals as one undo step. A group goes
 * whole, as it does on delete, so the clipboard holds every sibling that leaves the garden.
 */
export function cutSelection(copy: () => void): void {
  const { garden } = useGardenStore.getState();
  const ids = expandToGroups(useUiStore.getState().selectedIds, garden.structures);
  if (ids.length === 0) return;
  // `copy` reads the selection.
  useUiStore.getState().setSelection(ids);
  copy();
  useGardenStore.getState().checkpoint();
  useGardenStore.getState().applyGardenPatch(withoutObjects(garden, new Set(ids)));
  useUiStore.getState().clearSelection();
}
