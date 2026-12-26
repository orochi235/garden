import { beforeEach, expect, it } from 'vitest';
import { createSeedling, createTray } from '../../model/nursery';
import { createPlanting, createStructure } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { showPlants } from './showPlants';

const ui = () => useUiStore.getState();

beforeEach(() => {
  ui().reset();
  const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
  const trays = ['Tray 1', 'Tray 2'].map((label, i) => ({
    ...createTray({ rows: 1, cols: 3, cellSize: 'medium', label }),
    id: `t${i + 1}`,
  }));
  const seedling = (id: string, trayId: string, col: number) => ({
    ...createSeedling({ cultivarId: 'basil', trayId, row: 0, col }),
    id,
  });
  useGardenStore.getState().loadGarden({
    ...blankGarden(),
    structures: [bed],
    plantings: ['p1', 'p2'].map((id, i) => ({
      ...createPlanting({ parentId: bed.id, cultivarId: 'basil', x: 1 + i, y: 1 }),
      id,
    })),
    nursery: { trays, seedlings: [seedling('s1', 't2', 0), seedling('s2', 't1', 0)] },
  });
});

it('opens the garden view and selects plantings', () => {
  ui().setAppMode('nursery');
  showPlants(['p1', 'p2']);
  expect(ui()).toMatchObject({ appMode: 'garden', selectedIds: ['p1', 'p2'] });
});

it('opens the garden view when any is a planting, and selects only what is there', () => {
  ui().setAppMode('nursery');
  showPlants(['s1', 'p2', 'gone']);
  expect(ui()).toMatchObject({ appMode: 'garden', selectedIds: ['p2'] });
});

it('brings plantings into sight', () => {
  ui().setLayerVisible('plantings', false);
  showPlants(['p1']);
  expect(ui().layerVisibility.plantings).toBe(true);
  // The view may be of some other part of the garden.
  expect(ui().gardenViewRequest).toEqual({ kind: 'reset' });
});

it('opens the first tray that seedlings are in, and selects only those in it', () => {
  const { nurseryViewResetTick } = ui();
  showPlants(['s1', 's2']);
  expect(ui()).toMatchObject({ appMode: 'nursery', currentTrayId: 't1' });
  expect(ui().selectedIds).toEqual(['s2']);
  expect(ui().nurseryViewResetTick).toBeGreaterThan(nurseryViewResetTick);
  showPlants(['s1']);
  expect(ui()).toMatchObject({ currentTrayId: 't2', selectedIds: ['s1'] });
});

it('selects a seedling that is in no tray, where there is nothing to open', () => {
  useGardenStore.setState(({ garden }) => {
    const seedlings = garden.nursery.seedlings.map((s) => ({ ...s, trayId: null }));
    return { garden: { ...garden, nursery: { ...garden.nursery, seedlings } } };
  });
  showPlants(['s1']);
  expect(ui()).toMatchObject({ appMode: 'garden', selectedIds: ['s1'] });
});

it('does nothing for plants that are gone', () => {
  ui().setSelection(['p1']);
  showPlants(['gone']);
  expect(ui()).toMatchObject({ appMode: 'garden', selectedIds: ['p1'] });
});
