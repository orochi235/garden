import { useGardenStore } from '../../store/gardenStore';
import { groundView } from '../../store/groundView';
import { useUiStore } from '../../store/uiStore';
import { goOnFromPointer, isHereByKeyboard } from '../focusOrigin';
import type { ActionDescriptor } from '../types';

function getLayerObjects(): { id: string }[] {
  const { activeLayer } = useUiStore.getState();
  const { garden } = useGardenStore.getState();
  if (activeLayer === 'structures') return garden.structures;
  if (activeLayer === 'zones') return garden.zones;
  if (activeLayer === 'plantings') return groundView().shown;
  return [];
}

function cycleSelection(dir: 1 | -1): void {
  const objects = getLayerObjects();
  if (objects.length === 0) return;

  const { selectedIds } = useUiStore.getState();
  const lastSelected = selectedIds[selectedIds.length - 1];
  const currentIdx = objects.findIndex((o) => o.id === lastSelected);

  let nextIdx: number;
  if (currentIdx === -1) {
    nextIdx = dir === 1 ? 0 : objects.length - 1;
  } else {
    nextIdx = (currentIdx + dir + objects.length) % objects.length;
  }

  goOnFromPointer();
  useUiStore.getState().select(objects[nextIdx].id);
}

/**
 * Tab moves on for someone who got here by keyboard, as anywhere else, or the controls couldn't be
 * reached without a mouse. After a click, on the canvas, a button, or nothing, it cycles, in the view
 * that shows what it selects.
 */
const canCycle = () => useUiStore.getState().appMode === 'garden' && !isHereByKeyboard();

export const cycleSelectionNextAction: ActionDescriptor = {
  id: 'editing.cycleSelectionNext',
  label: 'Select next object',
  shortcut: { key: 'Tab' },
  scope: 'canvas',
  targets: ['none'],
  canExecute: canCycle,
  execute: () => cycleSelection(1),
};

export const cycleSelectionPrevAction: ActionDescriptor = {
  id: 'editing.cycleSelectionPrev',
  label: 'Select previous object',
  shortcut: { key: 'Tab', shift: true },
  scope: 'canvas',
  targets: ['none'],
  canExecute: canCycle,
  execute: () => cycleSelection(-1),
};
