import { EMPTY_CLIMATE, type Plan } from '@eric/planner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeedling, createTray, setCell } from '../model/nursery';
import { createPlanting, createStructure, type Planting, type Structure } from '../model/types';
import { withKnownEndings } from '../testing/knownEndings';
import { blankGarden, useGardenStore } from './gardenStore';
import { usePlanStore } from './planStore';
import { useUiStore } from './uiStore';

withKnownEndings();

// Peas from Mar 23 to Jun 8, and tomatoes after them until the frost.
const PLAN: Plan = {
  id: 'plan',
  version: 1,
  name: '2027 plan',
  year: 2027,
  orderLeadWeeks: 3,
  climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14', zone: '6b' },
  entries: [
    { id: 'peas', cultivarId: 'peas', cropId: 'peas' },
    { id: 'tomato', cultivarId: 'tomato', cropId: 'tomato', outdoorDate: '2027-06-10' },
    { id: 'early', cultivarId: 'tomato', cropId: 'tomato', outdoorDate: '2027-05-04' },
  ],
};

const store = () => useGardenStore.getState();
const plantings = () => store().garden.plantings;
const at = ({ x, y }: { x: number; y: number }) => ({ x, y });
const placed = () => plantings().map(at);

const makeBed = (type = 'raised-bed', size = 4): Structure => ({
  ...createStructure({ type, x: 5, y: 7, width: size, length: size }),
  id: 'bed',
});
const pot = () => makeBed('pot', 2);
const plant = (cultivarId: string, fields: Partial<Planting> = {}): Planting => ({
  ...createPlanting({ parentId: 'bed', cultivarId, planEntryId: cultivarId, x: 1, y: 1 }),
  ...fields,
});
const load = (bed: Structure, existing: Planting[]) =>
  store().loadGarden({ ...blankGarden(), structures: [bed], plantings: existing });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 1));
  localStorage.clear();
  useUiStore.getState().reset();
  usePlanStore.setState({ plans: [], currentPlanId: null });
  usePlanStore.getState().addPlan(PLAN);
});
afterEach(() => vi.useRealTimers());

describe('adding a plant where another stands', () => {
  it('stays put if that is done by then, and moves over if not', () => {
    const peas = plant('peas');
    load(makeBed(), [peas]);
    const [{ x, y }] = plantings();
    const nearest = (planEntryId: string) => {
      store().addPlanting({ parentId: 'bed', cultivarId: 'tomato', planEntryId, x, y });
      const added = at(plantings()[1]);
      store().undo();
      return Math.hypot(added.x - x, added.y - y);
    };
    // Within the cell of two inches that it lands in.
    expect(nearest('tomato')).toBeLessThan(0.2);
    expect(nearest('early')).toBeGreaterThan(0.5);
  });

  it('shares the middle of a pot with what comes before it', () => {
    load(pot(), [plant('peas')]);
    store().addPlanting({
      parentId: 'bed',
      cultivarId: 'tomato',
      planEntryId: 'tomato',
      x: 0,
      y: 0,
    });
    expect(placed()).toEqual([
      { x: 1, y: 1 },
      { x: 1, y: 1 },
    ]);
  });
});

it('places many over a crop that is done by then', () => {
  load(makeBed(), []);
  const peas = store().placeMany('bed', 'peas', 1000, 'peas');
  expect(peas).toBeGreaterThan(40);
  expect(store().placeMany('bed', 'tomato', 10, 'early')).toBe(0);
  expect(store().placeMany('bed', 'tomato', 10, 'tomato')).toBe(4);
  expect(plantings()).toHaveLength(peas + 4);
});

it('shares the slots of a new layout by time', () => {
  load(makeBed(), [
    plant('peas'),
    plant('peas', { x: 2 }),
    plant('tomato', { x: 1 }),
    plant('tomato', { x: 3, planEntryId: 'early' }),
  ]);
  const points = [1, 2, 3].map((x) => ({ x, y: x }));
  store().commitStructureUpdate('bed', { layout: { type: 'snap-points', points } });
  const [first, second, after, during] = placed();
  expect(after).toEqual(first);
  expect(new Set([first, second, during].map((p) => p.x)).size).toBe(3);
});

describe('planting out where peas still stand', () => {
  const TODAY = '2027-06-01';
  const loadWithSeedling = (bed: Structure, existing: Planting[]) => {
    const tray = createTray({ rows: 1, cols: 2, cellSize: 'medium', label: 'Tray 1' });
    const seedling = createSeedling({
      cultivarId: 'tomato',
      trayId: tray.id,
      row: 0,
      col: 0,
      planEntryId: 'tomato',
    });
    const trays = [setCell(tray, 0, 0, { state: 'sown', seedlingId: seedling.id })];
    store().loadGarden({
      ...blankGarden(),
      structures: [bed],
      plantings: existing,
      nursery: { trays, seedlings: [seedling] },
    });
    return seedling.id;
  };
  const peas = () => plant('peas', { plantedOn: '2027-03-23' });

  it('moves the planned plant to a free place, in one undo step', () => {
    const planned = plant('tomato', { id: 'planned', label: 'Old' });
    const seedling = loadWithSeedling(makeBed(), [peas(), planned]);
    expect(store().plantOut([seedling], 'bed', PLAN, TODAY)).toEqual(['planned']);
    expect(plantings()).toHaveLength(2);
    const moved = plantings().find((p) => p.id === 'planned')!;
    expect(moved).toMatchObject({ plantedOn: TODAY, planEntryId: 'tomato' });
    expect(Math.hypot(moved.x - 1, moved.y - 1)).toBeGreaterThan(1);
    expect(store().garden.nursery.seedlings).toEqual([]);

    store().undo();
    expect(plantings().find((p) => p.id === 'planned')).toEqual(planned);
    expect(store().garden.nursery.seedlings).toHaveLength(1);
  });

  it('moves nothing where there is no free place', () => {
    const seedling = loadWithSeedling(pot(), [peas(), plant('tomato')]);
    expect(store().plantOut([seedling], 'bed', PLAN, TODAY)).toEqual([]);
    expect(store().garden.nursery.seedlings).toHaveLength(1);
  });
});
