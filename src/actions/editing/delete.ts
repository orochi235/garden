import { withoutSeedlings } from '../../model/nursery';
import type { Garden } from '../../model/types';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { expandToGroups } from '../../utils/groups';
import type { ActionDescriptor } from '../types';
import { withoutObjects } from './removeObjects';

const countObjects = (g: Pick<Garden, 'structures' | 'zones' | 'plantings'>) =>
  g.structures.length + g.zones.length + g.plantings.length;

export const deleteAction: ActionDescriptor = {
  id: 'editing.delete',
  label: 'Delete',
  shortcut: [{ key: 'Delete' }, { key: 'Backspace' }],
  scope: 'canvas',
  targets: ['selection', 'objects'],
  canExecute: () => useUiStore.getState().selectedIds.length > 0,
  execute: () => {
    const { appMode, selectedIds, clearSelection } = useUiStore.getState();
    const { garden, checkpoint, applyGardenPatch } = useGardenStore.getState();
    const nursery = withoutSeedlings(garden.nursery, new Set(selectedIds));
    let objects = {};
    let isAny = nursery !== garden.nursery;
    // In the tray view, only seedlings are on the screen.
    if (appMode === 'garden') {
      // A group goes whole, as it does when dragged.
      const left = withoutObjects(garden, new Set(expandToGroups(selectedIds, garden.structures)));
      isAny ||= countObjects(left) < countObjects(garden);
      objects = left;
    }
    if (!isAny) return;
    checkpoint();
    applyGardenPatch({ ...objects, nursery });
    clearSelection();
  },
};
