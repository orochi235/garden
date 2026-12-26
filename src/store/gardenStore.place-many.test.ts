import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { freePositions } from '../model/bedSpace';
import type { Layout } from '../model/layout';
import { createSeedling, createTray, setCell } from '../model/nursery';
import {
  createPlanting,
  createStructure,
  createZone,
  type Planting,
  type Structure,
  type Zone,
} from '../model/types';
import { blankGarden, useGardenStore } from './gardenStore';
import { useUiStore } from './uiStore';

const store = () => useGardenStore.getState();
const plantings = () => store().garden.plantings;
const seedlings = () => store().garden.nursery.seedlings;

beforeEach(() => useUiStore.getState().reset());
afterEach(() => useUiStore.getState().reset());

function open(parent: Structure | Zone, existing: Planting[] = []) {
  store().loadGarden({
    ...blankGarden(),
    structures: 'type' in parent ? [parent] : [],
    zones: 'type' in parent ? [] : [parent],
    plantings: existing,
  });
}

const makeBed = (layout?: Layout | null): Structure => {
  const bed = createStructure({ type: 'raised-bed', x: 5, y: 7, width: 4, length: 4 });
  return layout === undefined ? bed : { ...bed, layout };
};
const makePot = () => createStructure({ type: 'pot', x: 5, y: 7, width: 2, length: 2 });

describe('placeMany', () => {
  it('places many in one undo step, linked', () => {
    const bed = makeBed();
    open(bed);
    expect(store().placeMany(bed.id, 'tomato', 3, 'e1')).toBe(3);
    expect(plantings()).toHaveLength(3);
    for (const planting of plantings()) {
      expect(planting).toMatchObject({ parentId: bed.id, cultivarId: 'tomato', planEntryId: 'e1' });
      expect(planting).not.toHaveProperty('plantedOn');
    }
    store().undo();
    expect(plantings()).toEqual([]);
    expect(store().canUndo()).toBe(false);
    store().redo();
    expect(plantings()).toHaveLength(3);
  });

  it('leaves plants unlinked when given no entry', () => {
    const bed = makeBed();
    open(bed);
    store().placeMany(bed.id, 'tomato', 1);
    expect(plantings()[0]).not.toHaveProperty('planEntryId');
  });

  it('places what fits and says how many', () => {
    const bed = makeBed();
    open(bed);
    expect(store().placeMany(bed.id, 'tomato', 50)).toBe(4);
    expect(plantings()).toHaveLength(4);
    expect(store().placeMany(bed.id, 'tomato', 1)).toBe(0);
    store().undo();
    expect(store().canUndo()).toBe(false);
  });

  const points = [1, 2, 3].map((x) => ({ x, y: 4 - x }));
  const parents: [string, Structure | Zone][] = [
    ['cell-grid', makeBed()],
    ['no layout', makeBed(null)],
    ['grid', makeBed({ type: 'grid', cellSizeFt: 1 })],
    ['snap-points', makeBed({ type: 'snap-points', points: [...points, points[0]] })],
    ['snap-points, with none', makeBed({ type: 'snap-points', points: [] })],
    ['single', makePot()],
    ['zone', createZone({ x: 1, y: 1, width: 5, length: 3 })],
  ];
  describe.each(parents)('in a bed with %s', (_, parent) => {
    it.each([0, 1, 2])('places exactly as many as fit beside %i others', (count) => {
      // Off any slot, as a plant is after it is dragged there.
      const others = [1.3, 2.7]
        .slice(0, count)
        .map((x) => createPlanting({ parentId: parent.id, cultivarId: 'basil', x, y: 1.3 }));
      open(parent, others);
      const free = freePositions(parent, plantings(), 'tomato', Number.POSITIVE_INFINITY);
      expect(store().placeMany(parent.id, 'tomato', 50, 'e1')).toBe(free.length);

      const added = plantings().filter((p) => p.planEntryId === 'e1');
      expect(added.map(({ x, y }) => ({ x, y }))).toEqual(free);
      expect(plantings()).toHaveLength(count + free.length);
      if (free.length > 0) {
        expect(new Set(plantings().map((p) => `${p.x},${p.y}`)).size).toBe(plantings().length);
      }
      expect(store().placeMany(parent.id, 'tomato', 1)).toBe(0);
    });
  });

  it.each([0, -1])('places nothing for a count of %i', (count) => {
    const bed = makeBed();
    open(bed);
    expect(store().placeMany(bed.id, 'tomato', count)).toBe(0);
    expect(plantings()).toEqual([]);
  });

  it('places nothing while plantings are locked', () => {
    const bed = makeBed();
    open(bed);
    useUiStore.getState().setLayerLocked('plantings', true);
    expect(store().placeMany(bed.id, 'tomato', 2)).toBe(0);
    expect(plantings()).toEqual([]);
    expect(store().canUndo()).toBe(false);
  });

  it('places nothing in a bed that is gone, a path, or an exclusion zone', () => {
    const path = createStructure({ type: 'path', x: 0, y: 0, width: 4, length: 4 });
    const zone = createZone({ x: 0, y: 0, width: 4, length: 4, pattern: 'crosshatch' });
    store().loadGarden({ ...blankGarden(), structures: [path], zones: [zone] });
    for (const id of ['gone', path.id, zone.id]) {
      expect(store().placeMany(id, 'tomato', 2)).toBe(0);
    }
    expect(plantings()).toEqual([]);
    expect(store().canUndo()).toBe(false);
  });
});

describe('sowMany', () => {
  /** Two rows of three, with the second cell sown. */
  function openTray() {
    const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label: 'A' });
    const basil = createSeedling({ cultivarId: 'basil', trayId: tray.id, row: 0, col: 1 });
    store().loadGarden({
      ...blankGarden(),
      nursery: {
        trays: [setCell(tray, 0, 1, { state: 'sown', seedlingId: basil.id })],
        seedlings: [basil],
      },
    });
    useUiStore.getState().setAppMode('nursery');
    return tray.id;
  }
  const cells = () =>
    seedlings()
      .filter((s) => s.cultivarId === 'tomato')
      .map((s) => [s.row, s.col]);

  it('sows the empty cells in reading order, in one undo step', () => {
    const trayId = openTray();
    expect(store().sowMany(trayId, 'tomato', 3, 'e1')).toBe(3);
    expect(cells()).toEqual([
      [0, 0],
      [0, 2],
      [1, 0],
    ]);
    expect(seedlings().map((s) => s.planEntryId)).toEqual([undefined, 'e1', 'e1', 'e1']);
    store().undo();
    expect(seedlings()).toHaveLength(1);
    expect(store().canUndo()).toBe(false);
  });

  it('sows what fits and says how many', () => {
    const trayId = openTray();
    expect(store().sowMany(trayId, 'tomato', 50)).toBe(5);
    expect(store().sowMany(trayId, 'tomato', 1)).toBe(0);
    expect(store().sowMany('gone', 'tomato', 1)).toBe(0);
    expect(seedlings()).toHaveLength(6);
    store().undo();
    expect(store().canUndo()).toBe(false);
  });
});
