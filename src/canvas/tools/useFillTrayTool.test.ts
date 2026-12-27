import { afterEach, beforeEach, expect, it } from 'vitest';
import { createTray, type Tray, trayInteriorOffsetIn } from '../../model/nursery';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { trayWorldOrigin } from '../adapters/nurseryLayout';
import { getTrayDropTargets } from '../layouts/trayDropTargets';
import { fillTrayGesture } from './useFillTrayTool';

beforeEach(() => {
  useUiStore.getState().reset();
  useGardenStore.getState().loadGarden(blankGarden());
});

afterEach(() => usePlanStore.setState({ plans: [], currentPlanId: null }));

const twoByThree = () => createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 't' });
const nursery = () => useGardenStore.getState().garden.nursery;
const seedlings = () => nursery().seedlings;

/** Shift-drags from a tray's first cell to one of its targets. */
function fill(tray: Tray, kind: string) {
  const origin = trayWorldOrigin(tray, nursery());
  const at = (x: number, y: number) => ({
    worldX: origin.x + x,
    worldY: origin.y + y,
    shift: true,
    alt: false,
  });
  const off = trayInteriorOffsetIn(tray);
  const target = getTrayDropTargets(tray).find((t) => t.meta.kind === kind)!.pose;
  const handle = fillTrayGesture.start(at(off.x + 0.1, off.y + 0.1));
  handle?.move(at(target.x, target.y));
  handle?.end(at(target.x, target.y));
}

const TARGETS = [
  { kind: 'cell', count: 1 },
  { kind: 'row', count: 3 },
  { kind: 'col', count: 2 },
  { kind: 'all', count: 6 },
];

it.each(TARGETS)('sows the plan entry in hand (over a $kind target)', ({ kind, count }) => {
  const tray = twoByThree();
  useGardenStore.getState().addTray(tray);
  useUiStore.getState().setSeedDragCultivarId('basil', 'e2');
  fill(tray, kind);
  expect(seedlings().map((s) => s.planEntryId)).toEqual(Array(count).fill('e2'));
});

it("links what it sows to the plan's only entry for the crop", () => {
  const { createPlan, addEntries } = usePlanStore.getState();
  addEntries(createPlan().id, [{ cultivarId: 'basil', cropId: 'basil' }]);
  const [entry] = usePlanStore.getState().plans[0].entries;
  const tray = twoByThree();
  useGardenStore.getState().addTray(tray);
  useUiStore.getState().setSeedDragCultivarId('basil');
  fill(tray, 'row');
  expect(seedlings().map((s) => s.planEntryId)).toEqual(Array(3).fill(entry.id));
});

it.each(TARGETS)('fills a tray below the first (over a $kind target)', ({ kind, count }) => {
  const [first, second] = [twoByThree(), twoByThree()];
  useGardenStore.getState().addTray(first);
  useGardenStore.getState().addTray(second);
  useUiStore.getState().setSeedDragCultivarId('basil');
  fill(second, kind);
  expect(seedlings().map((s) => s.trayId)).toEqual(Array(count).fill(second.id));
});
