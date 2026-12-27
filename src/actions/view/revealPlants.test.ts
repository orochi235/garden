import { EMPTY_CLIMATE, type Plan, type PlanEntry } from '@eric/planner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInsertAdapter } from '../../canvas/adapters/insert';
import { createGardenPaletteDrag } from '../../canvas/drag/gardenPaletteDrag';
import { createSeedling, createTray, setCell } from '../../model/nursery';
import { createPlanting, createStructure, type Garden, type Planting } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { groundView } from '../../store/groundView';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { withKnownEndings } from '../../testing/knownEndings';
import { placing } from './noteHidden';
import { showPlants } from './showPlants';

const PEAS: PlanEntry = { id: 'e-peas', cultivarId: 'peas', cropId: 'peas' }; // Mar 23 to Jun 8
const TOMATO: PlanEntry = { id: 'e-tomato', cultivarId: 'tomato', cropId: 'tomato' }; // May 4 to Oct 14
const PLAN: Plan = {
  id: 'p',
  version: 1,
  name: '2027 plan',
  year: 2027,
  orderLeadWeeks: 3,
  climate: {
    ...EMPTY_CLIMATE,
    source: 'typed',
    zone: '6b',
    lastFrost: '04-20',
    firstFrost: '10-14',
    frostPattern: 'seasonal',
  },
  entries: [PEAS, TOMATO],
};

const BED = {
  ...createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 }),
  id: 'bed',
};
const plant = (id: string, cultivarId: string, fields: Partial<Planting> = {}): Planting => ({
  ...createPlanting({ parentId: 'bed', cultivarId, x: 2, y: 2 }),
  id,
  ...fields,
});
const OLD = { plantedOn: '2025-04-01', outOn: '2025-06-01' };

const ui = () => useUiStore.getState();
const store = () => useGardenStore.getState();
const isShown = (id: string) => groundView().shown.some((p) => p.id === id);
function open(plantings: Planting[], parts: Partial<Garden> = {}) {
  store().loadGarden({ ...blankGarden(), structures: [BED], plantings, ...parts });
}

withKnownEndings();
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2027, 0, 15), toFake: ['Date'] });
  ui().reset();
  usePlanStore.setState({ plans: [PLAN], currentPlanId: 'p' });
});
afterEach(() => {
  vi.useRealTimers();
  ui().reset();
  usePlanStore.setState({ plans: [], currentPlanId: null });
});

describe('showing plants', () => {
  it('goes to the whole season for a hidden one, and leaves the date for one in sight', () => {
    open([plant('peas', 'peas'), plant('tomato', 'tomato')]);
    ui().setGardenDate('2027-07-10');
    showPlants(['tomato']);
    expect(ui()).toMatchObject({ gardenDate: '2027-07-10', selectedIds: ['tomato'] });
    showPlants(['peas']);
    expect(ui()).toMatchObject({ gardenDate: null, selectedIds: ['peas'] });
  });

  it('goes to the first day of the first, for plants of another season', () => {
    open([
      plant('later', 'peas', { plantedOn: '2025-09-01', outOn: '2025-10-01' }),
      plant('first', 'peas', OLD),
      plant('with', 'tomato', OLD),
    ]);
    showPlants(['later', 'first', 'with']);
    // Only what the day shows can be selected.
    expect(ui()).toMatchObject({ gardenDate: '2025-04-01', selectedIds: ['first', 'with'] });
  });

  it('stays at the whole season when that shows any', () => {
    open([plant('peas', 'peas'), plant('old', 'peas', OLD)]);
    ui().setGardenDate('2027-07-10');
    showPlants(['old', 'peas']);
    expect(ui()).toMatchObject({ gardenDate: null, selectedIds: ['peas'] });
  });
});

describe('undo and redo', () => {
  it('bring what they change into sight', () => {
    open([plant('peas', 'peas')]);
    store().markPlanted(['peas'], '2027-03-20');
    ui().setGardenDate('2027-08-01');
    store().undo();
    expect(ui().gardenDate).toBeNull();
    ui().setGardenDate('2027-08-01');
    store().redo();
    expect(ui().gardenDate).toBeNull();
  });

  it('leave the date alone when what they change is in sight, or is gone', () => {
    open([plant('peas', 'peas'), plant('tomato', 'tomato')]);
    ui().setGardenDate('2027-07-10');
    store().commitPlantingUpdate('tomato', { label: 'Tall' });
    store().undo();
    expect(ui().gardenDate).toBe('2027-07-10');
    store().placeMany('bed', 'peas', 1, 'e-peas');
    store().undo();
    expect(ui().gardenDate).toBe('2027-07-10');
  });

  it('leave the date alone for the hidden plants of a bed that they change', () => {
    open([plant('peas', 'peas')]);
    ui().setGardenDate('2027-07-10');
    store().removeStructure('bed');
    store().undo();
    expect(ui().gardenDate).toBe('2027-07-10');
    expect(store().garden.plantings).toHaveLength(1);
  });

  it('select nothing that is hidden', () => {
    open([plant('peas', 'peas'), plant('tomato', 'tomato')]);
    ui().setSelection(['peas', 'tomato']);
    store().updateGarden({ name: 'Mine' });
    ui().setGardenDate('2027-07-10');
    store().undo();
    expect(ui()).toMatchObject({ gardenDate: '2027-07-10', selectedIds: ['tomato'] });
  });

  it('bring back a planned plant that planting out took the place of, and its seedling', () => {
    let tray = createTray({ rows: 1, cols: 1, cellSize: 'medium', label: 'Tray 1' });
    const seedling = createSeedling({ cultivarId: 'tomato', trayId: tray.id, row: 0, col: 0 });
    tray = setCell(tray, 0, 0, { state: 'sown', seedlingId: seedling.id });
    open([plant('tomato', 'tomato')], { nursery: { trays: [tray], seedlings: [seedling] } });
    ui().setGardenDate('2027-02-01');
    expect(store().plantOut([seedling.id], 'bed', PLAN, '2027-01-15')).toEqual(['tomato']);
    expect(isShown('tomato')).toBe(true);
    store().undo();
    expect(ui().gardenDate).toBeNull();
    expect(isShown('tomato')).toBe(true);
    expect(store().garden.nursery.seedlings.map((s) => s.id)).toEqual([seedling.id]);
  });
});

describe('placing a plant that the date hides', () => {
  function drop(cultivarId: string) {
    createGardenPaletteDrag({ getEntry: () => null }).commit({
      cultivarId,
      color: '#fff',
      parentId: 'bed',
      x: 1,
      y: 1,
      footprintRadiusFt: 0.25,
    });
  }

  it('says when it goes in, or came out', () => {
    open([]);
    ui().setGardenDate('2027-04-01');
    drop('tomato');
    const [tomato] = store().garden.plantings;
    expect(ui().notice).toEqual({
      text: "1 placed: Tomato. It goes in May 4, so it isn't shown on Apr 1.",
      plantIds: [tomato.id],
    });
    ui().setGardenDate('2027-07-10');
    drop('peas');
    expect(ui().notice?.text).toBe(
      "1 placed: Peas. It comes out about Jun 8, so it isn't shown on Jul 10.",
    );
    vi.setSystemTime(new Date(2027, 6, 1));
    drop('peas');
    expect(ui().notice?.text).toBe(
      "1 placed: Peas. It came out about Jun 8, so it isn't shown on Jul 10.",
    );
  });

  it('says nothing for one in sight', () => {
    open([]);
    ui().setGardenDate('2027-07-10');
    drop('tomato');
    expect(ui().notice).toBeNull();
  });

  it('says so once for several, with the reason if they share one', () => {
    const peas = { cultivarId: 'peas', x: 1, y: 1, parentId: 'bed' };
    open([]);
    ui().setGardenDate('2027-07-10');
    placing(() => store().placeMany('bed', 'peas', 2, 'e-peas'));
    expect(ui().notice?.text).toBe(
      "2 placed: Peas. They come out about Jun 8, so they aren't shown on Jul 10.",
    );
    ui().setGardenDate('2027-02-01');
    placing(() => {
      store().addPlanting(peas);
      store().addPlanting({ ...peas, cultivarId: 'tomato' });
    });
    expect(ui().notice?.text).toBe("2 placed. They aren't shown on Feb 1.");
  });

  it('says so for a pasted plant, and selects only what is shown', () => {
    open([plant('peas', 'peas'), plant('tomato', 'tomato')]);
    const adapter = createInsertAdapter();
    const copied = adapter.snapshotSelection?.(['peas', 'tomato']);
    if (!copied) throw new Error('nothing copied');
    ui().setGardenDate('2027-07-10');
    const pasted = adapter.commitPaste?.(copied, { dx: 1, dy: 1 }) ?? [];
    adapter.applyOps?.(
      [
        ...pasted.map((node) => ({ apply: () => adapter.insertNode?.(node) })),
        { apply: () => adapter.setSelection?.(pasted.map((p) => p.id)) },
      ] as never,
      'Paste',
    );
    const [peas, tomato] = pasted;
    expect(ui().notice).toMatchObject({ plantIds: [peas.id] });
    expect(ui().selectedIds).toEqual([tomato.id]);
  });
});
