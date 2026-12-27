import { createPlan, type Plan, type PlanEntry } from '@eric/planner';
import { describe, expect, it } from 'vitest';
import { createSeedling, createTray } from './nursery';
import { entryFor, entryMethod, type PlantRef, plantRefs, soleEntry } from './planLinks';
import { createGarden, createPlanting, createStructure, type Garden } from './types';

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
  entries,
});

type Matched = Pick<PlantRef, 'cultivarId' | 'stage' | 'planEntryId'>;
const basil = (planEntryId?: string): Matched => ({
  cultivarId: 'basil',
  stage: 'planned',
  planEntryId,
});
const SEEDLING: Matched = { cultivarId: 'basil', stage: 'seedling' };

/** A bed and a tray, each with a name. */
function places() {
  const at = { x: 0, y: 0, width: 4, length: 4 };
  const bed = createStructure({ type: 'raised-bed', label: 'Raised Bed 2', ...at });
  const tray = createTray({ rows: 4, cols: 6, cellSize: 'medium', label: 'Tray 1' });
  return { bed, tray };
}

function gardenOf(parts: Partial<Garden>): Garden {
  return { ...createGarden({ name: 'Test', widthFt: 20, lengthFt: 20 }), ...parts };
}

describe('plantRefs', () => {
  it('reads the stage, link, label, and hardening of each plant, and leaves out a seedling in no tray', () => {
    const { bed, tray } = places();
    const at = { parentId: bed.id, x: 1, y: 1, cultivarId: 'basil' };
    const planned = createPlanting({ ...at, planEntryId: 'b', label: 'By the door' });
    const planted = createPlanting({ ...at, plantedOn: '2027-05-12' });
    const toComeOut = createPlanting({ ...at, plantedOn: '2027-05-12', outOn: '2027-06-02' });
    const finished = createPlanting({ ...at, plantedOn: '2027-05-12', outOn: TODAY });
    const plain = createSeedling({ cultivarId: 'basil', trayId: tray.id, planEntryId: 'a' });
    const named = {
      ...createSeedling({ cultivarId: 'basil', trayId: tray.id }),
      labelOverride: 'Gift',
      hardeningSince: '2027-04-27',
    };
    const gone = createSeedling({ cultivarId: 'basil' });
    const garden = gardenOf({
      structures: [bed],
      plantings: [planned, planted, toComeOut, finished],
      nursery: { trays: [tray], seedlings: [plain, named, gone] },
    });
    const inBed = { cultivarId: 'basil', parentId: bed.id };
    const inTray = { cultivarId: 'basil', parentId: tray.id, stage: 'seedling' };
    expect(plantRefs(garden, TODAY)).toEqual([
      { ...inBed, id: planned.id, stage: 'planned', planEntryId: 'b', label: 'By the door' },
      { ...inBed, id: planted.id, stage: 'planted', label: 'Basil' },
      { ...inBed, id: toComeOut.id, stage: 'planted', label: 'Basil' },
      { ...inBed, id: finished.id, stage: 'finished', label: 'Basil' },
      { ...inTray, id: plain.id, planEntryId: 'a' },
      { ...inTray, id: named.id, label: 'Gift', hardeningSince: '2027-04-27' },
    ]);
  });
});

describe('entryMethod', () => {
  it("is the entry's own, or its crop's default", () => {
    expect(entryMethod({ ...A, method: 'direct' })).toBe('direct');
    expect(entryMethod(A)).toBe('indoors');
    expect(entryMethod({ id: 'c', cultivarId: 'carrot', cropId: 'carrot' })).toBe('direct');
  });

  it("is the crop's default when the crop doesn't have the entry's, as the plan dates it", () => {
    const carrot = { id: 'c', cultivarId: 'carrot', cropId: 'carrot' };
    expect(entryMethod({ ...carrot, method: 'indoors' })).toBe('direct');
  });

  it('is unknown for a crop with no timing', () => {
    const grass = { id: 'g', cultivarId: 'lemongrass', cropId: 'lemongrass' };
    expect(entryMethod(grass)).toBeUndefined();
  });
});

describe('entryFor', () => {
  it('follows the link over the order of the entries', () => {
    expect(entryFor(basil('b'), planOf(A, B))).toBe(B);
    expect(entryFor({ ...SEEDLING, planEntryId: 'b' }, planOf(A, B))).toBe(B);
  });

  it('ignores a link to another cultivar', () => {
    const tomato: Matched = { cultivarId: 'tomato.roma', stage: 'planned', planEntryId: 'b' };
    expect(entryFor(tomato, planOf(A, B, TOMATO))).toBe(TOMATO);
  });

  it('falls back to the first entry when the link is unknown', () => {
    expect(entryFor(basil('gone'), planOf(A, B))).toBe(A);
  });

  it('finds no entry for a cultivar not in the plan', () => {
    expect(entryFor(basil(), planOf(TOMATO))).toBeUndefined();
    expect(entryFor(basil('t'), planOf(TOMATO))).toBeUndefined();
  });

  it('gives an unlinked seedling the first indoor entry', () => {
    const direct: PlanEntry = { ...A, method: 'direct' };
    const plan = planOf(direct, B);
    expect(entryFor(SEEDLING, plan)).toBe(B);
    expect(entryFor(basil(), plan)).toBe(direct);
    expect(entryFor({ ...SEEDLING, planEntryId: 'a' }, plan)).toBe(direct);
  });

  it('gives an unlinked seedling any entry when none is indoors', () => {
    const direct: PlanEntry = { ...A, method: 'direct' };
    expect(entryFor(SEEDLING, planOf(TOMATO, direct, { ...B, method: 'direct' }))).toBe(direct);
  });
});

describe('soleEntry', () => {
  it('links only when there is one candidate', () => {
    const direct: PlanEntry = { ...A, method: 'direct' };
    expect(soleEntry('basil', false, planOf(A, B))).toBeUndefined();
    expect(soleEntry('basil', false, planOf(TOMATO))).toBeUndefined();
    expect(soleEntry('basil', false, planOf(TOMATO, direct))).toBe(direct);
    expect(soleEntry('basil', true, planOf(direct))).toBeUndefined();
    expect(soleEntry('basil', true, planOf(direct, B))).toBe(B);
  });
});
