import { structureLook, zoneLook } from '../../model/types';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import type { ActionDescriptor } from '../types';

interface Place {
  x: number;
  y: number;
}

/** The first place that many feet on, or as many again, where none of `others` is. */
function placeAfter({ x, y }: Place, dx: number, dy: number, others: Place[]): Place {
  const next = { x: x + dx, y: y + dy };
  const isTaken = others.some((o) => Math.hypot(o.x - next.x, o.y - next.y) < 1e-6);
  return isTaken ? placeAfter(next, dx, dy, others) : next;
}

export const duplicateAction: ActionDescriptor = {
  id: 'objects.duplicate',
  label: 'Duplicate',
  shortcut: { key: 'd', meta: true },
  scope: 'canvas',
  targets: ['selection'],
  canExecute: () => useUiStore.getState().selectedIds.length > 0,
  execute: () => {
    const { selectedIds, setSelection } = useUiStore.getState();
    const { garden, addObjects } = useGardenStore.getState();
    const { gridCellSizeFt: cell, structures, zones } = garden;
    const isSelected = ({ id }: { id: string }) => selectedIds.includes(id);
    const ids = addObjects({
      structures: structures.filter(isSelected).map((s) => ({
        ...structureLook(s),
        ...placeAfter(s, Math.max(cell, s.width), Math.max(cell, s.length), structures),
      })),
      zones: zones
        .filter(isSelected)
        .map((z) => ({ ...zoneLook(z), ...placeAfter(z, cell, cell, zones) })),
    });
    if (ids.length > 0) setSelection(ids);
  },
};
