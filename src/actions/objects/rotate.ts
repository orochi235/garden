import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import type { ActionDescriptor } from '../types';
import { animateRotation } from './animateRotation';

function rotate(ccw: boolean): void {
  const { selectedIds, layerLocked } = useUiStore.getState();
  const { garden, checkpoint } = useGardenStore.getState();
  const inSelection = ({ id }: { id: string }) => selectedIds.includes(id);
  const structures = layerLocked.structures
    ? []
    : garden.structures.filter((s) => inSelection(s) && s.shape !== 'circle');
  const zones = layerLocked.zones ? [] : garden.zones.filter(inSelection);
  if (structures.length + zones.length === 0) return;

  checkpoint();

  for (const s of structures) {
    const rotation = (s.rotation + (ccw ? 270 : 90)) % 360;
    animateRotation(s.id, 'structures', s.width, s.length, s.length, s.width, rotation);
  }
  for (const z of zones) {
    animateRotation(z.id, 'zones', z.width, z.length, z.length, z.width, 0);
  }
}

export const rotateCwAction: ActionDescriptor = {
  id: 'objects.rotateCw',
  label: 'Rotate Clockwise',
  shortcut: { key: 'r' },
  scope: 'canvas',
  targets: ['selection'],
  transient: true,
  canExecute: () => useUiStore.getState().selectedIds.length > 0,
  execute: () => rotate(false),
};

export const rotateCcwAction: ActionDescriptor = {
  id: 'objects.rotateCcw',
  label: 'Rotate Counter-Clockwise',
  shortcut: { key: 'R', shift: true },
  scope: 'canvas',
  targets: ['selection'],
  transient: true,
  canExecute: () => useUiStore.getState().selectedIds.length > 0,
  execute: () => rotate(true),
};
