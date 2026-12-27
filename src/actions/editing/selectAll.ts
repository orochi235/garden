import { useGardenStore } from '../../store/gardenStore';
import { groundView } from '../../store/groundView';
import { useUiStore } from '../../store/uiStore';
import type { ActionDescriptor } from '../types';

export const selectAllAction: ActionDescriptor = {
  id: 'editing.selectAll',
  label: 'Select all',
  shortcut: { key: 'a', meta: true },
  scope: 'canvas',
  targets: ['none'],
  execute: () => {
    const { activeLayer, appMode, currentTrayId, setSelection } = useUiStore.getState();
    const { garden } = useGardenStore.getState();
    let ids: string[] = [];
    if (appMode === 'nursery') {
      ids = garden.nursery.seedlings
        .filter((s) => s.trayId !== null && s.trayId === currentTrayId)
        .map((s) => s.id);
    } else if (activeLayer === 'structures') ids = garden.structures.map((s) => s.id);
    else if (activeLayer === 'zones') ids = garden.zones.map((z) => z.id);
    else if (activeLayer === 'plantings') ids = groundView().shown.map((p) => p.id);
    if (ids.length > 0) setSelection(ids);
  },
};
