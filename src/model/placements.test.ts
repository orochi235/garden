import { createPlan, EMPTY_CLIMATE, type Plan, type PlanEntry } from '@eric/planner';
import { describe, expect, it } from 'vitest';
import { withKnownEndings } from '../testing/knownEndings';
import { getCultivar } from './cultivars';
import { createSeedling, createTray } from './nursery';
import { placementsByEntry, unplanned } from './placements';
import { createGarden, createPlanting, createStructure, createZone, type Garden } from './types';

const TODAY = '2027-06-01';

const A: PlanEntry = {
  id: 'a',
  cultivarId: 'basil',
  cropId: 'basil',
  outdoorDate: '2027-05-11',
};
const B: PlanEntry = { ...A, id: 'b', outdoorDate: '2027-06-15' };
const TOMATO: PlanEntry = { id: 't', cultivarId: 'tomato.roma', cropId: 'tomato' };

const planOf = (...entries: PlanEntry[]): Plan => ({
  ...createPlan({ id: 'plan', name: 'Test', year: 2027 }),
  climate: {
    ...EMPTY_CLIMATE,
    lastFrost: '04-20',
    firstFrost: '10-14',
    frostPattern: 'seasonal',
  },
  entries,
});

/** A bed, a zone, and a tray, each with a name. */
function places() {
  const at = { x: 0, y: 0, width: 4, length: 4 };
  const bed = createStructure({ type: 'raised-bed', label: 'Raised Bed 2', ...at });
  const zone = createZone({ label: 'Back row', ...at });
  const tray = createTray({ rows: 4, cols: 6, cellSize: 'medium', label: 'Tray 1' });
  return { bed, zone, tray };
}

function gardenOf(parts: Partial<Garden>): Garden {
  return { ...createGarden({ name: 'Test', widthFt: 20, lengthFt: 20 }), ...parts };
}

withKnownEndings();

describe('placementsByEntry', () => {
  it('lists where each entry is, by place and stage', () => {
    const { bed, zone, tray } = places();
    const planting = (parentId: string, planEntryId: string, plantedOn?: string) =>
      createPlanting({ parentId, x: 1, y: 1, cultivarId: 'basil', planEntryId, plantedOn });
    const inZone = planting(zone.id, 'a');
    const planted = planting(bed.id, 'a', '2027-05-12');
    const planned = Array.from({ length: 4 }, () => planting(bed.id, 'a'));
    const second = planting(bed.id, 'b');
    const seedlings = Array.from({ length: 12 }, () =>
      createSeedling({ cultivarId: 'basil', trayId: tray.id }),
    );
    const orphan = planting('no-such-bed', 'a');
    const garden = gardenOf({
      structures: [bed],
      zones: [zone],
      plantings: [inZone, planted, second, ...planned, orphan],
      nursery: { trays: [tray], seedlings },
    });

    const ids = (plants: { id: string }[]) => plants.map((p) => p.id);
    const inBed = { parentId: bed.id, label: 'Raised Bed 2' };
    const placements = placementsByEntry(garden, planOf(A, B, TOMATO), TODAY);
    expect([...placements.keys()].sort()).toEqual(['a', 'b']);
    expect(placements.get('a')).toEqual([
      { ...inBed, stage: 'planned', plantIds: ids(planned) },
      { ...inBed, stage: 'planted', plantIds: [planted.id] },
      { parentId: zone.id, label: 'Back row', stage: 'planned', plantIds: [inZone.id] },
      { parentId: tray.id, label: 'Tray 1', stage: 'seedling', plantIds: ids(seedlings) },
    ]);
    expect(placements.get('b')).toEqual([{ ...inBed, stage: 'planned', plantIds: [second.id] }]);
  });
});

it('names a place with no label by its kind', () => {
  const { bed, zone } = places();
  const garden = gardenOf({
    structures: [{ ...bed, label: '' }],
    zones: [{ ...zone, label: '' }],
    plantings: [bed, zone].map(({ id }) =>
      createPlanting({ parentId: id, x: 1, y: 1, cultivarId: 'basil' }),
    ),
  });
  const placements = placementsByEntry(garden, planOf(A), TODAY).get('a');
  expect(placements?.map((p) => p.label)).toEqual(['Raised Bed', 'Zone']);
});

it('tells places that share a name apart', () => {
  const { bed } = places();
  const beds = ['one', 'two'].map((id) => ({ ...bed, id, label: 'Small Pot' }));
  const garden = gardenOf({
    structures: beds,
    plantings: beds.map(({ id }) =>
      createPlanting({ parentId: id, x: 1, y: 1, cultivarId: 'basil' }),
    ),
  });
  const placements = placementsByEntry(garden, planOf(A), TODAY).get('a');
  expect(placements?.map((p) => p.label)).toEqual(['Small Pot 1', 'Small Pot 2']);
});

describe('unplanned', () => {
  it('lists each unplanned cultivar once', () => {
    const { bed, tray } = places();
    const roma = getCultivar('tomato.roma');
    if (!roma) throw new Error('no Roma');
    const inBed = (cultivarId: string) =>
      createPlanting({ parentId: bed.id, x: 1, y: 1, cultivarId });
    const garden = gardenOf({
      structures: [bed],
      plantings: ['basil', 'tomato.roma', 'tomato.roma', 'tomato.mine', 'not-known'].map(inBed),
      nursery: {
        trays: [tray],
        seedlings: ['tomato.roma', 'carrot'].map((cultivarId) =>
          createSeedling({ cultivarId, trayId: tray.id }),
        ),
      },
      collection: [{ ...roma, id: 'tomato.mine' }],
    });
    expect(unplanned(garden, planOf(A), TODAY)).toEqual([
      { cultivarId: 'tomato.roma', cropId: 'tomato' },
      { cultivarId: 'tomato.mine', cropId: 'tomato' },
      { cultivarId: 'carrot', cropId: 'carrot' },
    ]);
  });
});

describe('a plant gone before the season', () => {
  const { bed } = places();
  const plant = (cultivarId: string, plantedOn?: string, outOn?: string) =>
    createPlanting({ parentId: bed.id, x: 1, y: 1, cultivarId, plantedOn, outOn });
  const lastYears = plant('tomato.roma', '2026-05-04');
  const pulled = plant('tomato.roma', '2026-05-04', '2027-01-01');
  const stillThere = plant('tomato.roma', '2026-05-04', '2027-01-02');
  const planned = plant('tomato.roma');

  it("isn't counted for the plan", () => {
    const garden = gardenOf({
      structures: [bed],
      plantings: [lastYears, pulled, stillThere, planned],
    });
    const placements = placementsByEntry(garden, planOf(TOMATO), '2026-08-01').get('t');
    expect(placements?.map((p) => [p.stage, p.plantIds])).toEqual([
      ['planned', [planned.id]],
      ['planted', [stillThere.id]],
    ]);
  });

  it('is counted while it is only planned', () => {
    const early = { ...TOMATO, outdoorDate: '2026-09-01', outDate: '2026-12-01' };
    const garden = gardenOf({ structures: [bed], plantings: [planned] });
    expect(placementsByEntry(garden, planOf(early), TODAY).get('t')).toMatchObject([
      { stage: 'planned', plantIds: [planned.id] },
    ]);
  });

  it("isn't missing from the plan", () => {
    const garden = gardenOf({ structures: [bed], plantings: [lastYears] });
    expect(unplanned(garden, planOf(A), TODAY)).toEqual([]);
    const kept = gardenOf({ structures: [bed], plantings: [stillThere] });
    expect(unplanned(kept, planOf(A), TODAY)).toHaveLength(1);
  });
});
