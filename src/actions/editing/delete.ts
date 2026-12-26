import { withoutSeedlings } from '../../model/nursery';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { expandToGroups } from '../../utils/groups';
import type { ActionDescriptor } from '../types';
import { withoutObjects } from './removeObjects';

export const deleteAction: ActionDescriptor = {
  id: 'editing.delete',
  label: 'Delete',
  shortcut: [{ key: 'Delete' }, { key: 'Backspace' }],
  scope: 'canvas',
  targets: ['selection', 'objects'],
  transient: true,
  canExecute: () => useUiStore.getState().selectedIds.length > 0,
  execute: () => {
    const { appMode, selectedIds, clearSelection } = useUiStore.getState();
    const { garden, checkpoint, applyGardenPatch } = useGardenStore.getState();
    if (appMode === 'nursery') {
      // Only seedlings, as nothing else is on the screen.
      const nursery = withoutSeedlings(garden.nursery, new Set(selectedIds));
      if (nursery === garden.nursery) return;
      checkpoint();
      applyGardenPatch({ nursery });
    } else {
      if (selectedIds.length === 0) return;
      // Auto-expand to group siblings: drag and marquee already auto-expand,
      // so destructive ops do too (keeps the "group is one logical unit"
      // invariant — partial deletion of a group leaves a fragmented group).
      checkpoint();
      applyGardenPatch(
        withoutObjects(garden, new Set(expandToGroups(selectedIds, garden.structures))),
      );
    }
    clearSelection();
  },
};
