import { beforeEach, expect, it } from 'vitest';
import { createTray, trayInteriorOffsetIn } from '../../model/nursery';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { getTrayDropTargets } from '../layouts/trayDropTargets';
import { fillTrayGesture } from './useFillTrayTool';

beforeEach(() => {
  useUiStore.getState().reset();
  useGardenStore.getState().loadGarden(blankGarden());
});

it.each([
  { kind: 'cell', count: 1 },
  { kind: 'row', count: 3 },
  { kind: 'col', count: 2 },
  { kind: 'all', count: 6 },
])('sows the plan entry in hand (over a $kind target)', ({ kind, count }) => {
  const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
  useGardenStore.getState().addTray(tray);
  useUiStore.getState().setSeedDragCultivarId('basil', 'e2');

  const at = (worldX: number, worldY: number) => ({ worldX, worldY, shift: true, alt: false });
  const off = trayInteriorOffsetIn(tray);
  const target = getTrayDropTargets(tray).find((t) => t.meta.kind === kind)!.pose;
  const handle = fillTrayGesture.start(at(off.x + 0.1, off.y + 0.1));
  handle?.move(at(target.x, target.y));
  handle?.end(at(target.x, target.y));

  const { seedlings } = useGardenStore.getState().garden.nursery;
  expect(seedlings.map((s) => s.planEntryId)).toEqual(Array(count).fill('e2'));
});
