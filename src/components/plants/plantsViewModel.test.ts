import { describe, expect, it } from 'vitest';
import { getAllCultivars } from '../../model/cultivars';
import { createGarden, createPlanting, createStructure } from '../../model/types';
import { buildPlantRows } from './plantsViewModel';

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

describe('buildPlantRows', () => {
  it('emits a row for each planting with kind="planting"', () => {
    const { garden, planting, bed, cv } = gardenWithOnePlanting();
    const rows = buildPlantRows(garden, { actions: [] }, TODAY);
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row.id).toBe(planting.id);
    expect(row.kind).toBe('planting');
    expect(row.cultivarId).toBe(cv.id);
    expect(row.parentId).toBe(bed.id);
    expect(row.location).toBe('Bed A');
    expect(row.stage).toBe('planted');
    expect(row.name).toBe(cv.name);
    expect(row.x).toBe(1);
    expect(row.y).toBe(1);
  });

  it("names a cultivar that is only in the garden's collection", () => {
    const { garden, planting, cv } = gardenWithOnePlanting();
    planting.cultivarId = 'mine';
    garden.collection = [{ ...cv, id: 'mine', name: 'My own' }];
    const [row] = buildPlantRows(garden, { actions: [] }, TODAY);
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
    const rows = buildPlantRows(garden, { actions: [] }, TODAY);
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
    const rows = buildPlantRows(garden, { actions: [] }, TODAY);
    expect(rows[0].location).toBe('Zone X');
  });

  it('uses "—" when parent cannot be found', () => {
    const garden = createGarden({ name: 't', widthFt: 10, lengthFt: 10 });
    const cv = getAllCultivars()[0];
    garden.plantings.push(createPlanting({ parentId: 'ghost', x: 0, y: 0, cultivarId: cv.id }));
    const rows = buildPlantRows(garden, { actions: [] }, TODAY);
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
    const rows = buildPlantRows(garden, { actions: [] }, TODAY);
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
    const rows = buildPlantRows(garden, { actions: [] }, TODAY);
    expect(rows[0].location).toBe('—');
  });

  it('populates nextAction (first by date) and allActions for a plant from the schedule', () => {
    const { garden, planting } = gardenWithOnePlanting();
    const schedule = {
      actions: [
        {
          plantId: planting.id,
          cultivarId: planting.cultivarId,
          actionId: 'sow',
          label: 'Sow',
          date: '2026-03-15',
          earliest: '2026-03-15',
          latest: '2026-03-15',
          conflicts: [],
        },
        {
          plantId: planting.id,
          cultivarId: planting.cultivarId,
          actionId: 'transplant',
          label: 'Transplant',
          date: '2026-05-01',
          earliest: '2026-05-01',
          latest: '2026-05-15',
          conflicts: [],
        },
        {
          plantId: 'unrelated',
          cultivarId: 'x',
          actionId: 'noise',
          label: 'Noise',
          date: '2026-02-01',
          earliest: '2026-02-01',
          latest: '2026-02-01',
          conflicts: [],
        },
      ],
    };
    const rows = buildPlantRows(garden, schedule, TODAY);
    expect(rows).toHaveLength(1);
    expect(rows[0].nextAction).toEqual({ name: 'Sow', date: '2026-03-15' });
    expect(rows[0].allActions).toHaveLength(2);
    expect(rows[0].allActions[0].label).toBe('Sow');
    expect(rows[0].allActions[1].label).toBe('Transplant');
  });

  it('takes the next action from today on, keeping past ones in allActions', () => {
    const { garden, planting } = gardenWithOnePlanting();
    const step = (label: string, date: string) => ({
      plantId: planting.id,
      cultivarId: planting.cultivarId,
      actionId: label,
      label,
      date,
      earliest: date,
      latest: date,
      conflicts: [],
    });
    const actions = [step('Sow', '2026-03-15'), step('Transplant', '2026-05-01')];
    const [row] = buildPlantRows(garden, { actions }, '2026-05-01');
    expect(row.nextAction).toEqual({ name: 'Transplant', date: '2026-05-01' });
    expect(row.allActions).toHaveLength(2);
    expect(buildPlantRows(garden, { actions }, '2026-05-02')[0].nextAction).toBeNull();
  });
});
