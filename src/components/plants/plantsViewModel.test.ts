import { createPlan, EMPTY_CLIMATE, type Plan } from '@eric/planner';
import { describe, expect, it, vi } from 'vitest';
import { getAllCultivars } from '../../model/cultivars';
import { firstJob } from '../../model/dueJobs';
import { createSeedling, createTray } from '../../model/nursery';
import { createGarden, createPlanting, createStructure } from '../../model/types';
import { buildPlantRows } from './plantsViewModel';

vi.mock('../../model/dueJobs', { spy: true });

function gardenWithOnePlanting() {
  const garden = createGarden({ name: 't', widthFt: 10, lengthFt: 10 });
  const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
  bed.label = 'Bed A';
  garden.structures.push(bed);
  const cv = getAllCultivars()[0];
  const planting = createPlanting({ parentId: bed.id, x: 1, y: 1, cultivarId: cv.id });
  garden.plantings.push(planting);
  return { garden, bed, planting, cv };
}

const TODAY = '2026-01-01';
const PLAN: Plan = {
  ...createPlan({ id: 'plan', name: 'Test', year: 2026 }),
  climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' },
};

describe('buildPlantRows', () => {
  it('emits a row for each planting with kind="planting"', () => {
    const { garden, planting, bed, cv } = gardenWithOnePlanting();
    const rows = buildPlantRows(garden, { actions: [] }, PLAN, TODAY);
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row.id).toBe(planting.id);
    expect(row.kind).toBe('planting');
    expect(row.cultivarId).toBe(cv.id);
    expect(row.parentId).toBe(bed.id);
    expect(row.location).toBe('Bed A');
    expect(row.stage).toBe('planned');
    expect(row.name).toBe(cv.name);
    expect(row.x).toBe(1);
    expect(row.y).toBe(1);
  });

  it("names a cultivar that is only in the garden's collection", () => {
    const { garden, planting, cv } = gardenWithOnePlanting();
    planting.cultivarId = 'mine';
    garden.collection = [{ ...cv, id: 'mine', name: 'My own' }];
    const [row] = buildPlantRows(garden, { actions: [] }, PLAN, TODAY);
    expect(row.name).toBe('My own');
    expect(row.speciesId).toBe(cv.speciesId);
  });

  it('falls back to cultivarId for missing cultivar but still emits row', () => {
    const garden = createGarden({ name: 't', widthFt: 10, lengthFt: 10 });
    const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    garden.structures.push(bed);
    garden.plantings.push({
      id: 'p1',
      parentId: bed.id,
      cultivarId: 'does-not-exist',
      x: 0,
      y: 0,
      label: 'x',
      icon: null,
    });
    const rows = buildPlantRows(garden, { actions: [] }, PLAN, TODAY);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('does-not-exist');
    expect(rows[0].variety).toBeNull();
  });

  it('resolves zone label as location when parent is a zone', () => {
    const garden = createGarden({ name: 't', widthFt: 10, lengthFt: 10 });
    const zone = {
      id: 'z1',
      x: 0,
      y: 0,
      width: 5,
      length: 5,
      color: '#fff',
      label: 'Zone X',
      zIndex: 0,
      parentId: null,
      soilType: null,
      sunExposure: null,
      layout: null,
      pattern: null,
    };
    garden.zones.push(zone);
    const cv = getAllCultivars()[0];
    garden.plantings.push(createPlanting({ parentId: 'z1', x: 0, y: 0, cultivarId: cv.id }));
    const rows = buildPlantRows(garden, { actions: [] }, PLAN, TODAY);
    expect(rows[0].location).toBe('Zone X');
  });

  it('uses "—" when parent cannot be found', () => {
    const garden = createGarden({ name: 't', widthFt: 10, lengthFt: 10 });
    const cv = getAllCultivars()[0];
    garden.plantings.push(createPlanting({ parentId: 'ghost', x: 0, y: 0, cultivarId: cv.id }));
    const rows = buildPlantRows(garden, { actions: [] }, PLAN, TODAY);
    expect(rows[0].location).toBe('—');
  });

  it('emits a row per seedling with kind="seedling" and tray label as location', () => {
    const garden = createGarden({ name: 't', widthFt: 10, lengthFt: 10 });
    const cv = getAllCultivars()[0];
    garden.nursery.trays.push({
      id: 'tray1',
      label: 'Tray North',
      rows: 2,
      cols: 2,
      cellSize: 'medium',
      cellPitchIn: 1.5,
      widthIn: 10,
      heightIn: 10,
      slots: [
        { state: 'sown', seedlingId: 's1' },
        { state: 'empty', seedlingId: null },
        { state: 'empty', seedlingId: null },
        { state: 'empty', seedlingId: null },
      ],
    });
    garden.nursery.seedlings.push({
      id: 's1',
      cultivarId: cv.id,
      trayId: 'tray1',
      row: 0,
      col: 0,
      labelOverride: null,
    });
    const rows = buildPlantRows(garden, { actions: [] }, PLAN, TODAY);
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe('seedling');
    expect(rows[0].id).toBe('s1');
    expect(rows[0].stage).toBe('seedling');
    expect(rows[0].location).toBe('Tray North');
    expect(rows[0].x).toBeNull();
    expect(rows[0].y).toBeNull();
  });

  it('renders location as "—" for seedling without a tray', () => {
    const garden = createGarden({ name: 't', widthFt: 10, lengthFt: 10 });
    const cv = getAllCultivars()[0];
    garden.nursery.seedlings.push({
      id: 's1',
      cultivarId: cv.id,
      trayId: null,
      row: null,
      col: null,
      labelOverride: null,
    });
    const rows = buildPlantRows(garden, { actions: [] }, PLAN, TODAY);
    expect(rows[0].location).toBe('—');
  });

  it('lists every step of a plant in allActions, and none of another', () => {
    const { garden, planting } = gardenWithOnePlanting();
    const step = (plantId: string, label: string, date: string) => ({
      plantId,
      cultivarId: planting.cultivarId,
      actionId: label,
      label,
      date,
      earliest: date,
      latest: date,
      conflicts: [],
    });
    const actions = [
      step('unrelated', 'Noise', '2025-02-01'),
      step(planting.id, 'Sow', '2025-03-15'),
      step(planting.id, 'Transplant', '2026-05-01'),
    ];
    const [row] = buildPlantRows(garden, { actions }, PLAN, TODAY);
    expect(row.allActions.map((a) => a.label)).toEqual(['Sow', 'Transplant']);
  });

  /** Roma tomatoes in a bed, planned and planted, and in a tray. */
  function tomatoes(counts: { planned?: number; planted?: number; seedlings?: number }) {
    const garden = createGarden({ name: 't', widthFt: 10, lengthFt: 10 });
    const cultivarId = 'tomato.roma';
    const many = <T>(count = 0, make: () => T) => Array.from({ length: count }, make);
    const inBed = { parentId: 'bed', x: 0, y: 0, cultivarId };
    garden.plantings = [
      ...many(counts.planned, () => createPlanting(inBed)),
      ...many(counts.planted, () => createPlanting({ ...inBed, plantedOn: '2026-05-04' })),
    ];
    const tray = createTray({ rows: 4, cols: 6, cellSize: 'medium', label: 'Tray' });
    garden.nursery = {
      trays: [tray],
      seedlings: many(counts.seedlings, () => createSeedling({ cultivarId, trayId: tray.id })),
    };
    return garden;
  }

  it('gives each plant its stage, and its own first job still due', () => {
    const garden = tomatoes({ planned: 1, planted: 1, seedlings: 1 });
    garden.plantings.push(
      createPlanting({ parentId: 'bed', x: 0, y: 0, cultivarId: 'tomato.brandywine' }),
    );
    const rows = buildPlantRows(garden, { actions: [] }, PLAN, TODAY);
    expect(rows.map((r) => [r.stage, r.nextAction?.actionId, r.nextAction?.count])).toEqual([
      ['planned', 'harden-off', 1],
      ['planted', undefined, undefined],
      ['planned', 'order', 1],
      ['seedling', 'harden-off', 1],
    ]);
  });

  it('moves only the seedlings hardening off on to transplanting', () => {
    const garden = tomatoes({ seedlings: 2 });
    garden.nursery.seedlings[1].hardeningSince = '2026-04-27';
    const rows = buildPlantRows(garden, { actions: [] }, PLAN, TODAY);
    expect(rows.map((r) => [r.hardening, r.nextAction?.actionId])).toEqual([
      [false, 'harden-off'],
      [true, 'transplant'],
    ]);
  });

  it('keeps a next action to the end of its window', () => {
    const garden = tomatoes({ planned: 1 });
    const next = (today: string) =>
      buildPlantRows(garden, { actions: [] }, PLAN, today)[0].nextAction;
    expect(next('2026-05-03')).toMatchObject({ actionId: 'harden-off' });
    expect(next('2026-05-08')).toMatchObject({ actionId: 'transplant' });
    expect(next('2026-05-09')).toBeNull();
  });

  it('works out what is due once for plants that are alike', () => {
    vi.mocked(firstJob).mockClear();
    const garden = tomatoes({ planned: 6, seedlings: 3 });
    const rows = buildPlantRows(garden, { actions: [] }, PLAN, TODAY);
    expect(rows).toHaveLength(9);
    expect(firstJob).toHaveBeenCalledTimes(2);
  });

  it('groups the garden once, however many kinds of plant it has', () => {
    const garden = tomatoes({ planned: 40, seedlings: 40 });
    garden.nursery.seedlings.forEach((s, i) => {
      s.planEntryId = `e${i}`;
    });
    let lookups = 0;
    const plan = new Proxy(PLAN, {
      get: (target, key) => {
        if (key === 'entries') lookups++;
        return Reflect.get(target, key);
      },
    });
    buildPlantRows(garden, { actions: [] }, plan, TODAY);
    expect(lookups).toBeLessThan(80 * 4);
  });
});
