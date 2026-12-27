import { EMPTY_CLIMATE, type Plan, type PlanEntry } from '@eric/planner';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Layout } from '../model/layout';
import { createSeedling, createTray, type Seedling, setCell, type Tray } from '../model/nursery';
import { placementsByEntry } from '../model/placements';
import { createPlanting, createStructure, type Planting, type Structure } from '../model/types';
import { blankGarden, useGardenStore } from './gardenStore';
import { useUiStore } from './uiStore';

const store = () => useGardenStore.getState();
const ui = () => useUiStore.getState();
const plantings = () => store().garden.plantings;
const seedlings = () => store().garden.nursery.seedlings;
const sownCells = () =>
  store().garden.nursery.trays.flatMap((t) => t.slots.filter((s) => s.state === 'sown'));

beforeEach(() => ui().reset());
afterEach(() => ui().reset());

const TODAY = '2027-05-04';
const EARLY: PlanEntry = { id: 'early', cultivarId: 'tomato', cropId: 'tomato' };
const LATE: PlanEntry = { ...EARLY, id: 'late', outdoorDate: '2027-06-15' };
const plan = (...entries: PlanEntry[]): Plan => ({
  id: 'p',
  version: 1,
  name: '2027 plan',
  year: 2027,
  orderLeadWeeks: 3,
  climate: EMPTY_CLIMATE,
  entries,
});

/** 4 ft × 4 ft, which holds four tomatoes. */
const makeBed = (layout?: Layout | null, id = 'bed'): Structure => {
  const bed = createStructure({ type: 'raised-bed', x: 5, y: 7, width: 4, length: 4 });
  return { ...bed, id, label: 'Bed', ...(layout !== undefined && { layout }) };
};
/** A tray of one row, holding these. */
function makeTray(sown: Partial<Seedling>[], label = 'Tray 1') {
  let tray: Tray = createTray({ rows: 1, cols: sown.length + 1, cellSize: 'medium', label });
  const planted = sown.map((fields, col) => ({
    ...createSeedling({ cultivarId: 'tomato', trayId: tray.id, row: 0, col }),
    ...fields,
  }));
  for (const [col, { id }] of planted.entries()) {
    tray = setCell(tray, 0, col, { state: 'sown', seedlingId: id });
  }
  return { tray, seedlings: planted };
}
const seeds = (...ids: string[]) => ids.map((id) => ({ id }));
const planned = (id: string, fields: Partial<Planting> = {}): Planting => ({
  ...createPlanting({ parentId: 'bed', cultivarId: 'tomato', x: 1, y: 1 }),
  id,
  ...fields,
});

function open(
  beds: Structure[],
  trays: ReturnType<typeof makeTray>[],
  existing: Planting[] = [],
  view: 'garden' | 'nursery' = 'nursery',
) {
  store().loadGarden({
    ...blankGarden(),
    structures: beds,
    plantings: existing,
    nursery: { trays: trays.map((t) => t.tray), seedlings: trays.flatMap((t) => t.seedlings) },
  });
  ui().setAppMode(view);
  ui().setCurrentTrayId(trays[0]?.tray.id ?? null);
}

describe('plantOut', () => {
  it('moves seedlings into a bed, planted today, with their cultivar, label, and link', () => {
    const tray = makeTray([
      { id: 'a', labelOverride: 'From Ana', planEntryId: 'early' },
      { id: 'b' },
      { id: 'c', cultivarId: 'basil' },
    ]);
    open([makeBed()], [tray]);
    const ids = store().plantOut(['a', 'b', 'c'], 'bed', plan(EARLY), TODAY);
    expect(plantings().map((p) => p.id)).toEqual(ids);
    expect(plantings()).toMatchObject([
      { cultivarId: 'tomato', label: 'From Ana', planEntryId: 'early', plantedOn: TODAY },
      { cultivarId: 'tomato', label: 'Tomato', plantedOn: TODAY },
      { cultivarId: 'basil', label: 'Basil', plantedOn: TODAY },
    ]);
    // In no entry, so there is none to link.
    expect(plantings()[2]).not.toHaveProperty('planEntryId');
    expect(new Set(plantings().map((p) => `${p.x},${p.y}`)).size).toBe(3);
  });

  it("names a custom cultivar's plant after it", () => {
    open([makeBed()], [makeTray([{ id: 'a', cultivarId: 'mine' }])]);
    store().setCollection([
      { ...store().garden.collection[0], id: 'mine', speciesId: 'tomato', name: 'Tomato, Mine' },
    ]);
    store().plantOut(['a'], 'bed', null, TODAY);
    expect(plantings()[0].label).toBe('Tomato, Mine');
  });

  it('empties their cells', () => {
    open([makeBed()], [makeTray(seeds('a', 'b', 'c'))]);
    store().plantOut(['a', 'c'], 'bed', null, TODAY);
    expect(seedlings().map((s) => s.id)).toEqual(['b']);
    const empty = { state: 'empty', seedlingId: null };
    expect(store().garden.nursery.trays[0].slots).toEqual([
      empty,
      { state: 'sown', seedlingId: 'b' },
      empty,
      empty,
    ]);
  });

  it('takes the places of planned plants of the same sowing first', () => {
    const tray = makeTray([
      { id: 'a', planEntryId: 'late', labelOverride: 'A' },
      { id: 'b', planEntryId: 'late' },
    ]);
    open([makeBed()], [tray], [planned('p1', { x: 3, y: 3, planEntryId: 'late', label: 'Old' })]);
    const ids = store().plantOut(['a', 'b'], 'bed', plan(EARLY, LATE), TODAY);
    expect(ids[0]).toBe('p1');
    expect(plantings()).toHaveLength(2);
    expect(plantings()[0]).toMatchObject({
      id: 'p1',
      x: 3,
      y: 3,
      label: 'A',
      planEntryId: 'late',
      plantedOn: TODAY,
    });
    expect(plantings()[1]).toMatchObject({ planEntryId: 'late', plantedOn: TODAY });
  });

  it('matches by cultivar where there is no plan, or no entry for it', () => {
    for (const current of [null, plan({ ...EARLY, cultivarId: 'basil', cropId: 'basil' })]) {
      const there = [
        planned('basil', { cultivarId: 'basil' }),
        planned('done', { plantedOn: '2027-04-01', x: 3 }),
        planned('p1', { x: 1, y: 3 }),
      ];
      open([makeBed()], [makeTray(seeds('a'))], there);
      expect(store().plantOut(['a'], 'bed', current, TODAY)).toEqual(['p1']);
      expect(plantings().map((p) => p.plantedOn)).toEqual([undefined, '2027-04-01', TODAY]);
    }
  });

  it('keeps the link of a place it takes when the seedling has none', () => {
    open([makeBed()], [makeTray(seeds('a'))], [planned('p1', { planEntryId: 'early' })]);
    store().plantOut(['a'], 'bed', plan(EARLY), TODAY);
    expect(plantings()).toMatchObject([{ id: 'p1', planEntryId: 'early', plantedOn: TODAY }]);
  });

  describe('with a sowing outdoors before the one started indoors', () => {
    const DIRECT: PlanEntry = { id: 'a', cultivarId: 'basil', cropId: 'basil', method: 'direct' };
    const INDOORS: PlanEntry = { ...DIRECT, id: 'b', method: 'indoors' };
    const both = plan(DIRECT, INDOORS);
    const basil = (id: string, planEntryId?: string) => ({ id, cultivarId: 'basil', planEntryId });
    const places = () =>
      [...placementsByEntry(store().garden, both, TODAY)].map(([entryId, there]) => [
        entryId,
        there.map((p) => `${p.plantIds.length} ${p.stage}`),
      ]);

    it('keeps an unlinked seedling in the sowing it belonged to', () => {
      open([makeBed()], [makeTray([basil('s')])]);
      expect(places()).toEqual([['b', ['1 seedling']]]);
      store().plantOut(['s'], 'bed', both, TODAY);
      expect(plantings()).toMatchObject([{ planEntryId: 'b' }]);
      expect(places()).toEqual([['b', ['1 planted']]]);
    });

    it('links the planned plant whose place it takes, too', () => {
      open([makeBed()], [makeTray([basil('s')])], [planned('p1', { cultivarId: 'basil' })]);
      expect(store().plantOut(['s'], 'bed', plan(INDOORS), TODAY)).toEqual(['p1']);
      expect(plantings()).toMatchObject([{ id: 'p1', planEntryId: 'b' }]);
    });

    it("keeps a seedling's own link, though its entry is gone", () => {
      open([makeBed()], [makeTray([basil('s', 'gone')])]);
      store().plantOut(['s'], 'bed', both, TODAY);
      expect(plantings()).toMatchObject([{ planEntryId: 'gone' }]);
    });
  });

  it('leaves a place it takes where it is, unless a bed of slots gets more plants too', () => {
    const points = [1, 2, 3].map((x) => ({ x, y: x }));
    // In the last slot, as when the plants before it have gone.
    const there = planned('p1', { x: 3, y: 3 });
    const at = () => plantings().map((p) => [p.x, p.y]);
    open([makeBed({ type: 'snap-points', points })], [makeTray(seeds('a', 'b'))], [there]);
    store().plantOut(['a'], 'bed', null, TODAY);
    const [[x, y]] = at();
    expect([x, y]).toEqual([3, 3]);
    store().undo();
    store().plantOut(['a', 'b'], 'bed', null, TODAY);
    expect(plantings()[0].id).toBe('p1');
    expect(at()).toHaveLength(2);
    expect(at()[0]).not.toEqual([3, 3]);
  });

  it("leaves another sowing's planned plants alone", () => {
    const other = planned('p1', { planEntryId: 'early' });
    open([makeBed()], [makeTray([{ id: 'a', planEntryId: 'late' }])], [other]);
    const [id] = store().plantOut(['a'], 'bed', plan(EARLY, LATE), TODAY);
    expect(id).not.toBe('p1');
    expect(plantings()).toHaveLength(2);
    expect(plantings()[0]).toEqual(other);
  });

  it('moves only what fits, and leaves the rest in the tray', () => {
    // The tray that the garden holds first goes first, whatever order they are asked for in.
    const [first, second] = [makeTray(seeds('a', 'b', 'c')), makeTray(seeds('d', 'e', 'f'), 'T2')];
    open([makeBed()], [first, second]);
    const ids = store().plantOut(['f', 'e', 'd', 'c', 'b', 'a'], 'bed', null, TODAY);
    expect(ids).toHaveLength(4);
    expect(plantings()).toHaveLength(4);
    expect(seedlings().map((s) => s.id)).toEqual(['e', 'f']);
    expect(sownCells().map((s) => s.seedlingId)).toEqual(['e', 'f']);
    // The bed is full, so nothing more goes, and there is no step to undo but the first.
    expect(store().plantOut(['e'], 'bed', null, TODAY)).toEqual([]);
    store().undo();
    expect(store().canUndo()).toBe(false);
  });

  const points = [1, 2, 3].map((x) => ({ x, y: 4 - x }));
  it.each<[string, Layout | null]>([
    ['cells', { type: 'cell-grid', cellSizeFt: 1 / 6 }],
    ['no layout', null],
    ['a grid', { type: 'grid', cellSizeFt: 1 }],
    ['snap points', { type: 'snap-points', points }],
    ['one place', { type: 'single' }],
  ])('never stacks or loses a plant in a bed with %s', (_, layout) => {
    const names = Array.from({ length: 12 }, (_, i) => `s${i}`);
    const there = [
      planned('basil', { cultivarId: 'basil', x: 2.7, y: 1.3 }),
      planned('p1', { x: 1.3, y: 1.3 }),
    ];
    open([makeBed(layout)], [makeTray(seeds(...names))], there);
    const ids = store().plantOut(names, 'bed', null, TODAY);
    expect(ids).toContain('p1');
    expect(new Set(ids).size).toBe(ids.length);
    expect(plantings()).toHaveLength(1 + ids.length);
    expect(plantings().filter((p) => p.plantedOn)).toHaveLength(ids.length);
    expect(seedlings()).toHaveLength(12 - ids.length);
    expect(sownCells()).toHaveLength(12 - ids.length);
    expect(new Set(plantings().map((p) => `${p.x},${p.y}`)).size).toBe(plantings().length);
  });

  it('drops the seedlings that went from the selection, and keeps the rest', () => {
    open([makeBed({ type: 'single' })], [makeTray(seeds('a', 'b'))]);
    ui().setSelection(['a', 'b']);
    store().plantOut(['a', 'b'], 'bed', null, TODAY);
    expect(ui().selectedIds).toEqual(['b']);
    store().undo();
    expect(ui().selectedIds).toEqual(['a', 'b']);
  });
});

describe('undo', () => {
  /** Where each of the two seedlings is, by its label: every one in just one place. */
  function places() {
    const inTray = seedlings().map((s) => [s.labelOverride, 'tray']);
    const inBed = plantings().map((p) => [p.label, p.plantedOn ? 'planted' : 'planned']);
    expect(sownCells().map((s) => s.seedlingId)).toEqual(seedlings().map((s) => s.id));
    return Object.fromEntries([...inTray, ...inBed]);
  }
  const start = () => {
    const tray = makeTray([
      { id: 'a', labelOverride: 'A' },
      { id: 'b', labelOverride: 'B' },
    ]);
    open([makeBed()], [tray], [planned('p1', { label: 'Plan' })]);
  };
  const BEFORE = { A: 'tray', B: 'tray', Plan: 'planned' };
  const AFTER = { A: 'planted', B: 'planted' };

  it.each(['garden', 'nursery'] as const)(
    'undoes and redoes the whole move from the %s view',
    (view) => {
      start();
      store().plantOut(['a', 'b'], 'bed', null, TODAY);
      expect(places()).toEqual(AFTER);
      for (let i = 0; i < 2; i++) {
        ui().setAppMode(view);
        store().undo();
        expect(places()).toEqual(BEFORE);
        expect([ui().appMode, store().canUndo()]).toEqual(['nursery', false]);
        ui().setAppMode(view);
        store().redo();
        expect(places()).toEqual(AFTER);
        expect([ui().appMode, store().canRedo()]).toEqual(['nursery', false]);
      }
    },
  );

  it('undoes later edits in either view before the move', () => {
    start();
    const ids = store().plantOut(['a', 'b'], 'bed', null, TODAY);
    ui().setAppMode('garden');
    store().removePlanting(ids[1]);
    expect(places()).toEqual({ A: 'planted' });
    ui().setAppMode('nursery');
    store().sowCell(store().garden.nursery.trays[0].id, 0, 0, 'basil');

    store().undo();
    expect(places()).toEqual({ A: 'planted' });
    store().undo();
    expect(places()).toEqual(AFTER);
    store().undo();
    expect(places()).toEqual(BEFORE);
    expect(store().canUndo()).toBe(false);
    for (let i = 0; i < 2; i++) store().redo();
    expect(places()).toEqual({ A: 'planted' });
  });
});

it.each(['a bed that is gone', 'seedlings that are gone', 'a locked layer'])(
  'changes nothing for %s',
  (what) => {
    open([makeBed()], [makeTray(seeds('a'))], [planned('p1')]);
    if (what === 'a locked layer') ui().setLayerLocked('plantings', true);
    const before = store().garden;
    const ids = what === 'seedlings that are gone' ? ['x', 'y'] : ['a'];
    const bed = what === 'a bed that is gone' ? 'gone' : 'bed';
    expect(store().plantOut(ids, bed, null, TODAY)).toEqual([]);
    expect(store().garden).toBe(before);
    expect(store().canUndo()).toBe(false);
  },
);
