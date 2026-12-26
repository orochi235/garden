import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSeedling, createTray, setCell } from '../model/nursery';
import { createPlanting, createStructure } from '../model/types';
import { serializeGarden } from '../utils/file';
import { blankGarden, useGardenStore } from './gardenStore';
import { useUiStore } from './uiStore';

const store = () => useGardenStore.getState();
const planting = () => store().garden.plantings[0];
const seedlings = () => store().garden.nursery.seedlings;
const savedPlanting = () =>
  JSON.parse(serializeGarden(store().garden)).scene.nodes.find(
    (n: { id: string }) => n.id === planting().id,
  ).data;

describe('a planting keeps its plan fields in the store', () => {
  beforeEach(() => {
    const garden = blankGarden();
    const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    garden.structures = [bed];
    garden.plantings = [
      createPlanting({ parentId: bed.id, x: 1, y: 1, cultivarId: 'tomato', planEntryId: 'e1' }),
    ];
    store().loadGarden(garden);
  });

  it('notices a change to the plan fields alone, through undo and redo', () => {
    store().commitPlantingUpdate(planting().id, { plantedOn: '2027-05-04' });
    expect(planting()).toMatchObject({ planEntryId: 'e1', plantedOn: '2027-05-04' });
    store().commitPlantingUpdate(planting().id, { planEntryId: 'e2' });
    expect(planting().planEntryId).toBe('e2');

    store().undo();
    expect(planting()).toMatchObject({ planEntryId: 'e1', plantedOn: '2027-05-04' });
    store().undo();
    expect(planting()).not.toHaveProperty('plantedOn');
    store().redo();
    expect(planting()).toMatchObject({ planEntryId: 'e1', plantedOn: '2027-05-04' });
  });

  it.each(['planEntryId', 'plantedOn'] as const)(
    'leaves no key behind once %s is set to undefined',
    (field) => {
      store().commitPlantingUpdate(planting().id, { plantedOn: '2027-05-04' });
      store().commitPlantingUpdate(planting().id, { [field]: undefined });
      expect(planting()).not.toHaveProperty(field);
      expect(Object.keys(savedPlanting())).not.toContain(field);
      store().undo();
      expect(planting()).toHaveProperty(field);
      store().redo();
      expect(planting()).not.toHaveProperty(field);
    },
  );
});

describe('a seedling keeps its plan entry', () => {
  const [a, b] = ['A', 'B'].map((label) =>
    createTray({ rows: 2, cols: 2, cellSize: 'medium', label }),
  );

  beforeEach(() => {
    const garden = blankGarden();
    const seedling = createSeedling({
      cultivarId: 'tomato',
      trayId: a.id,
      row: 0,
      col: 0,
      planEntryId: 'e1',
    });
    garden.nursery = {
      trays: [setCell(a, 0, 0, { state: 'sown', seedlingId: seedling.id }), b],
      seedlings: [seedling],
    };
    store().loadGarden(garden);
    // Undo follows the view.
    useUiStore.setState({ appMode: 'nursery' });
  });
  afterEach(() => useUiStore.setState({ appMode: 'garden' }));

  it('moved within a tray', () => {
    store().moveSeedling(a.id, 0, 0, 1, 1);
    expect(seedlings()[0]).toMatchObject({ row: 1, col: 1, planEntryId: 'e1' });
    store().moveSeedlingGroup(a.id, [{ seedlingId: seedlings()[0].id, toRow: 0, toCol: 1 }]);
    expect(seedlings()[0]).toMatchObject({ row: 0, col: 1, planEntryId: 'e1' });
  });

  it('moved between trays, through undo and redo', () => {
    const seedlingId = seedlings()[0].id;
    store().moveSeedlingsAcrossTrays([
      { seedlingId, fromTrayId: a.id, toTrayId: b.id, toRow: 1, toCol: 0 },
    ]);
    expect(seedlings()[0]).toMatchObject({ trayId: b.id, planEntryId: 'e1' });
    store().undo();
    expect(seedlings()[0]).toMatchObject({ trayId: a.id, planEntryId: 'e1' });
    store().redo();
    expect(seedlings()[0]).toMatchObject({ trayId: b.id, planEntryId: 'e1' });
  });
});

describe('the store saves the link it is given', () => {
  const tray = createTray({ rows: 2, cols: 2, cellSize: 'medium', label: 'A' });
  const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
  const links = () => seedlings().map((s) => s.planEntryId);

  beforeEach(() => {
    store().loadGarden({
      ...blankGarden(),
      structures: [bed],
      nursery: { trays: [tray], seedlings: [] },
    });
  });

  it('on a planting', () => {
    const at = { parentId: bed.id, x: 1, y: 1, cultivarId: 'tomato' };
    store().addPlanting({ ...at, planEntryId: 'e1' });
    expect(planting().planEntryId).toBe('e1');
    store().loadGarden({ ...blankGarden(), structures: [bed] });
    store().addPlanting(at);
    expect(planting()).not.toHaveProperty('planEntryId');
  });

  it('on a seedling, and on one that replaces another', () => {
    store().sowCell(tray.id, 0, 0, 'tomato');
    expect(seedlings()[0]).not.toHaveProperty('planEntryId');
    store().sowCell(tray.id, 0, 0, 'tomato', { replace: true, planEntryId: 'e1' });
    expect(links()).toEqual(['e1']);
  });

  it('on every seedling of a filled row, column, and tray', () => {
    store().fillRow(tray.id, 0, 'tomato', { planEntryId: 'e1' });
    expect(links()).toEqual(['e1', 'e1']);
    store().fillColumn(tray.id, 0, 'tomato', { planEntryId: 'e2' });
    expect(links()).toEqual(['e1', 'e1', 'e2']);
    store().fillTray(tray.id, 'tomato', { planEntryId: 'e3' });
    expect(links()).toEqual(['e1', 'e1', 'e2', 'e3']);
  });
});
