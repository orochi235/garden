import {
  createStructure,
  createZone,
  numberedLabel,
  objectLabels,
  structureTypeLabel,
} from '../../model/types';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { structuresCollide } from '../../utils/collision';
import type { ActionDescriptor } from '../types';

export const duplicateAction: ActionDescriptor = {
  id: 'objects.duplicate',
  label: 'Duplicate',
  shortcut: { key: 'd', meta: true },
  scope: 'canvas',
  targets: ['selection'],
  transient: true,
  canExecute: () => useUiStore.getState().selectedIds.length > 0,
  execute: () => {
    const { selectedIds, layerLocked, setSelection } = useUiStore.getState();
    const { garden, checkpoint, applyGardenPatch } = useGardenStore.getState();
    const { gridCellSizeFt: cellSize } = garden;
    let { structures, zones } = garden;
    const nextLabel = (base: string) => numberedLabel(base, objectLabels({ structures, zones }));

    const copyIds: string[] = [];
    for (const id of selectedIds) {
      const s = garden.structures.find((st) => st.id === id);
      if (s && !layerLocked.structures) {
        const copy = createStructure({
          type: s.type,
          x: s.x + Math.max(cellSize, s.width),
          y: s.y + Math.max(cellSize, s.length),
          width: s.width,
          length: s.length,
          label: nextLabel(structureTypeLabel(s.type)),
        });
        if (structuresCollide(copy, structures)) continue;
        structures = [...structures, copy];
        copyIds.push(copy.id);
      }
      const z = garden.zones.find((zn) => zn.id === id);
      if (z && !layerLocked.zones) {
        const { width, length } = z;
        const at = { x: z.x + cellSize, y: z.y + cellSize };
        const copy = createZone({ ...at, width, length, label: nextLabel('Zone') });
        zones = [...zones, copy];
        copyIds.push(copy.id);
      }
    }
    if (copyIds.length === 0) return;
    checkpoint();
    applyGardenPatch({ structures, zones });
    setSelection(copyIds);
  },
};
