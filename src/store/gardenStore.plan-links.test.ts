import { afterEach, beforeEach, expect, it } from 'vitest';
import { createSeedling, createTray, setCell } from '../model/nursery';
import { createPlanting, createStructure } from '../model/types';
import { blankGarden, useGardenStore } from './gardenStore';
import { useUiStore } from './uiStore';

const store = () => useGardenStore.getState();
const plantings = () => store().garden.plantings;
const links = () => [...plantings(), ...store().garden.nursery.seedlings].map((p) => p.planEntryId);
const dates = () => plantings().map((p) => p.plantedOn);

beforeEach(() => {
  useUiStore.getState().reset();
  const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
  const tray = createTray({ rows: 1, cols: 1, cellSize: 'medium', label: 'A' });
  const seedling = createSeedling({ cultivarId: 'tomato', trayId: tray.id, row: 0, col: 0 });
  store().loadGarden({
    ...blankGarden(),
    structures: [bed],
    plantings: [1, 2, 3].map((x) =>
      createPlanting({ parentId: bed.id, x, y: 1, cultivarId: 'tomato' }),
    ),
    nursery: {
      trays: [setCell(tray, 0, 0, { state: 'sown', seedlingId: seedling.id })],
      seedlings: [seedling],
    },
  });
});
afterEach(() => useUiStore.getState().reset());

it('links several plantings in one undo step', () => {
  const [a, b] = plantings();
  store().linkPlants([a.id, b.id], 'e1');
  expect(links()).toEqual(['e1', 'e1', undefined, undefined]);
  store().undo();
  expect(links()).toEqual([undefined, undefined, undefined, undefined]);
  expect(store().canUndo()).toBe(false);
});

it('links a seedling, undone from either view', () => {
  store().linkPlants([store().garden.nursery.seedlings[0].id], 'e1');
  expect(links()).toEqual([undefined, undefined, undefined, 'e1']);
  useUiStore.getState().setAppMode('nursery');
  store().undo();
  expect(links()[3]).toBeUndefined();
});

it('links plantings and seedlings together in one undo step', () => {
  const [{ id }] = plantings();
  store().linkPlants([id, store().garden.nursery.seedlings[0].id], 'e1');
  expect(links()).toEqual(['e1', undefined, undefined, 'e1']);
  store().undo();
  expect(links()).toEqual([undefined, undefined, undefined, undefined]);
  expect(store().canUndo()).toBe(false);
  store().redo();
  expect(links()).toEqual(['e1', undefined, undefined, 'e1']);
});

it('marks plantings planted, changes the date, and takes it back, each one undo step', () => {
  const ids = plantings().map((p) => p.id);
  store().markPlanted(ids.slice(0, 2), '2027-05-04');
  expect(dates()).toEqual(['2027-05-04', '2027-05-04', undefined]);
  store().markPlanted(ids, '2027-05-06');
  store().markPlanted(ids, null);
  for (const planting of plantings()) expect(planting).not.toHaveProperty('plantedOn');
  store().undo();
  expect(dates()).toEqual(['2027-05-06', '2027-05-06', '2027-05-06']);
  store().undo();
  store().undo();
  expect(dates()).toEqual([undefined, undefined, undefined]);
  expect(store().canUndo()).toBe(false);
});

it('marks seedlings as hardening off, and takes it back, each one undo step', () => {
  const since = () => store().garden.nursery.seedlings.map((s) => s.hardeningSince);
  const [{ id }] = store().garden.nursery.seedlings;
  store().markHardening([id, plantings()[0].id], '2027-04-27');
  expect(since()).toEqual(['2027-04-27']);
  store().markHardening([id], null);
  expect(store().garden.nursery.seedlings[0]).not.toHaveProperty('hardeningSince');
  store().undo();
  expect(since()).toEqual(['2027-04-27']);
  store().undo();
  expect(since()).toEqual([undefined]);
  expect(store().canUndo()).toBe(false);
});

it('leaves no undo step where nothing changes', () => {
  const [{ id }] = plantings();
  store().markHardening([store().garden.nursery.seedlings[0].id], null);
  store().markHardening(['gone', id], '2027-04-27');
  store().markPlanted([id], null);
  store().markPlanted(['gone'], '2027-05-04');
  store().linkPlants(['gone'], 'e1');
  expect(store().canUndo()).toBe(false);
  store().linkPlants([id], 'e1');
  store().linkPlants([id], 'e1');
  store().undo();
  expect(store().canUndo()).toBe(false);
});

it('changes nothing while plantings are locked, but still links seedlings on their own', () => {
  useUiStore.getState().setLayerLocked('plantings', true);
  const [{ id }] = plantings();
  const seedlingId = store().garden.nursery.seedlings[0].id;
  store().markPlanted([id], '2027-05-04');
  store().linkPlants([id, seedlingId], 'e1');
  store().markHardening([seedlingId], '2027-04-27');
  expect(store().garden.nursery.seedlings[0].hardeningSince).toBe('2027-04-27');
  expect(dates()).toEqual([undefined, undefined, undefined]);
  expect(links()).toEqual([undefined, undefined, undefined, undefined]);
  store().linkPlants([seedlingId], 'e1');
  expect(links()).toEqual([undefined, undefined, undefined, 'e1']);
});
