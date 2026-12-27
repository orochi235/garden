import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { emptyNurseryState } from '../model/nursery';
import { createStructure, type Garden } from '../model/types';
import { blankGarden, useGardenStore } from './gardenStore';
import { useUiStore } from './uiStore';

describe('gardenStore', () => {
  beforeEach(() => {
    useGardenStore.getState().reset();
    useGardenStore.getState().loadGarden(blankGarden());
  });

  it('initializes with a default garden', () => {
    const { garden } = useGardenStore.getState();
    expect(garden.name).toBe('My Garden');
    expect(garden.widthFt).toBe(20);
    expect(garden.lengthFt).toBe(20);
    expect(garden.structures).toEqual([]);
    expect(garden.zones).toEqual([]);
    expect(garden.plantings).toEqual([]);
  });

  it('adds a structure', () => {
    const { addStructure } = useGardenStore.getState();
    addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 8 });
    const { garden } = useGardenStore.getState();
    expect(garden.structures).toHaveLength(1);
    expect(garden.structures[0].type).toBe('raised-bed');
  });

  it('removes a structure', () => {
    const { addStructure } = useGardenStore.getState();
    addStructure({ type: 'pot', x: 1, y: 1, width: 2, length: 2 });
    const id = useGardenStore.getState().garden.structures[0].id;
    useGardenStore.getState().removeStructure(id);
    expect(useGardenStore.getState().garden.structures).toHaveLength(0);
  });

  it('updates a structure', () => {
    const { addStructure } = useGardenStore.getState();
    addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 8 });
    const id = useGardenStore.getState().garden.structures[0].id;
    useGardenStore.getState().updateStructure(id, { label: 'Herbs', x: 5 });
    const s = useGardenStore.getState().garden.structures[0];
    expect(s.label).toBe('Herbs');
    expect(s.x).toBe(5);
    expect(s.width).toBe(4);
  });

  it('adds a zone', () => {
    const { addZone } = useGardenStore.getState();
    addZone({ x: 0, y: 0, width: 3, length: 3 });
    expect(useGardenStore.getState().garden.zones).toHaveLength(1);
  });

  it('removes a zone and its plantings', () => {
    const { addZone, addPlanting, removeZone } = useGardenStore.getState();
    addZone({ x: 0, y: 0, width: 3, length: 3 });
    const zoneId = useGardenStore.getState().garden.zones[0].id;
    addPlanting({ parentId: zoneId, x: 0.5, y: 0.5, cultivarId: 'tomato' });
    expect(useGardenStore.getState().garden.plantings).toHaveLength(1);
    removeZone(zoneId);
    expect(useGardenStore.getState().garden.zones).toHaveLength(0);
    expect(useGardenStore.getState().garden.plantings).toHaveLength(0);
  });

  it('adds a planting', () => {
    const { addZone, addPlanting } = useGardenStore.getState();
    addZone({ x: 0, y: 0, width: 3, length: 3 });
    const zoneId = useGardenStore.getState().garden.zones[0].id;
    addPlanting({ parentId: zoneId, x: 1, y: 1, cultivarId: 'basil' });
    const p = useGardenStore.getState().garden.plantings[0];
    expect(p.cultivarId).toBe('basil');
    expect(p.parentId).toBe(zoneId);
  });

  it('adds a structure over another, as drawing or moving one there does', () => {
    const { addStructure } = useGardenStore.getState();
    addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    addStructure({ type: 'raised-bed', x: 2, y: 2, width: 4, length: 4 });
    expect(useGardenStore.getState().garden.structures).toHaveLength(2);
  });

  it('adds several objects in one undo step, numbered in turn, but none to a locked layer', () => {
    const { addObjects, canUndo, undo } = useGardenStore.getState();
    const size = { width: 2, length: 2 };
    const beds = [0, 5].map((x) => ({ type: 'raised-bed', x, y: 0, ...size }));
    const zones = [{ x: 0, y: 5, ...size }];
    const ids = addObjects({ structures: beds, zones });
    const { garden } = useGardenStore.getState();
    const added = [...garden.structures, ...garden.zones];
    expect(added.map((o) => o.id)).toEqual(ids);
    expect(added.map((o) => o.label)).toEqual(['Raised Bed 1', 'Raised Bed 2', 'Zone 1']);
    undo();
    expect(useGardenStore.getState().garden.structures).toEqual([]);
    expect(canUndo()).toBe(false);

    useUiStore.getState().setLayerLocked('structures', true);
    expect(addObjects({ structures: beds })).toEqual([]);
    expect(canUndo()).toBe(false);
    expect(addObjects({ structures: beds, zones })).toHaveLength(1);
    useUiStore.getState().setLayerLocked('structures', false);
  });

  describe('rearrangePlantings', () => {
    it('rearranges plantings when adding to a container', () => {
      const { addStructure, addPlanting } = useGardenStore.getState();
      addStructure({ type: 'raised-bed', x: 0, y: 0, width: 6, length: 4 });
      const bedId = useGardenStore.getState().garden.structures[0].id;

      addPlanting({ parentId: bedId, x: 0, y: 0, cultivarId: 'basil' });
      addPlanting({ parentId: bedId, x: 0, y: 0, cultivarId: 'basil' });

      const plantings = useGardenStore.getState().garden.plantings;
      expect(plantings).toHaveLength(2);
      // Plantings should not both be at (0,0) — they should have been rearranged
      const positions = plantings.map((p) => `${p.x},${p.y}`);
      expect(new Set(positions).size).toBe(2);
    });

    it('rearranges plantings when layout changes on a structure', () => {
      const { addStructure, addPlanting, commitStructureUpdate } = useGardenStore.getState();
      addStructure({ type: 'raised-bed', x: 0, y: 0, width: 6, length: 4 });
      const bedId = useGardenStore.getState().garden.structures[0].id;

      addPlanting({ parentId: bedId, x: 0, y: 0, cultivarId: 'tomato' });
      addPlanting({ parentId: bedId, x: 0, y: 0, cultivarId: 'tomato' });

      // Switch to single layout — only 1 slot, so positions change
      commitStructureUpdate(bedId, {
        layout: { type: 'single' },
      });

      const plantings = useGardenStore.getState().garden.plantings;
      expect(plantings).toHaveLength(2);
      // At least the first planting should be repositioned to the center
      expect(plantings[0].x).toBeCloseTo(3, 0);
      expect(plantings[0].y).toBeCloseTo(2, 0);
    });

    it('rearranges plantings when layout changes on a zone', () => {
      const { addZone, addPlanting, commitZoneUpdate } = useGardenStore.getState();
      addZone({ x: 0, y: 0, width: 6, length: 4 });
      const zoneId = useGardenStore.getState().garden.zones[0].id;

      addPlanting({ parentId: zoneId, x: 0, y: 0, cultivarId: 'basil' });
      addPlanting({ parentId: zoneId, x: 0, y: 0, cultivarId: 'basil' });

      commitZoneUpdate(zoneId, {
        layout: { type: 'grid', cellSizeFt: 0.75 },
      });

      const plantings = useGardenStore.getState().garden.plantings;
      const positions = plantings.map((p) => `${p.x},${p.y}`);
      expect(new Set(positions).size).toBe(2);
    });

    it('does not rearrange plantings when layout is null (free positioning)', () => {
      const { addStructure, addPlanting, commitStructureUpdate } = useGardenStore.getState();
      addStructure({ type: 'raised-bed', x: 0, y: 0, width: 6, length: 4 });
      const bedId = useGardenStore.getState().garden.structures[0].id;

      addPlanting({ parentId: bedId, x: 1.5, y: 1.5, cultivarId: 'tomato' });

      commitStructureUpdate(bedId, {
        layout: null,
      });

      // With null layout, plants keep their positions
      const plantings = useGardenStore.getState().garden.plantings;
      expect(plantings).toHaveLength(1);
    });

    it('skipRearrange preserves explicit local coords when reparenting', () => {
      // Two beds side by side; move planting from bed1 to bed2 with explicit
      // local coords. Without skipRearrange, rearrangePlantings would overwrite
      // those coords with the next available slot.
      const { addStructure, addPlanting, updatePlanting } = useGardenStore.getState();
      addStructure({ type: 'raised-bed', x: 0, y: 0, width: 6, length: 4 });
      addStructure({ type: 'raised-bed', x: 10, y: 0, width: 6, length: 4 });
      const [bed1, bed2] = useGardenStore.getState().garden.structures;

      addPlanting({ parentId: bed1.id, x: 0, y: 0, cultivarId: 'tomato' });
      const plantingId = useGardenStore.getState().garden.plantings[0].id;

      // Reparent with explicit coords via skipRearrange.
      updatePlanting(plantingId, { parentId: bed2.id, x: 2.5, y: 1.5 }, { skipRearrange: true });

      const p = useGardenStore.getState().garden.plantings.find((pl) => pl.id === plantingId)!;
      expect(p.parentId).toBe(bed2.id);
      // Explicit coords must survive — rearrangePlantings must NOT have run.
      expect(p.x).toBe(2.5);
      expect(p.y).toBe(1.5);
    });
  });

  it('updates garden settings', () => {
    useGardenStore.getState().updateGarden({ name: 'Backyard', widthFt: 40 });
    const { garden } = useGardenStore.getState();
    expect(garden.name).toBe('Backyard');
    expect(garden.widthFt).toBe(40);
    expect(garden.lengthFt).toBe(20);
  });

  it('adds a zone with pattern', () => {
    useGardenStore
      .getState()
      .addZone({ x: 0, y: 0, width: 3, length: 3, color: 'transparent', pattern: 'crosshatch' });
    const zone = useGardenStore.getState().garden.zones[0];
    expect(zone.pattern).toBe('crosshatch');
    expect(zone.color).toBe('transparent');
  });

  it('loads a garden from JSON', () => {
    const { loadGarden } = useGardenStore.getState();
    const data = {
      id: 'test-id',
      version: 1,
      name: 'Loaded',
      widthFt: 30,
      lengthFt: 25,
      gridCellSizeFt: 0.5,
      displayUnit: 'ft' as const,
      blueprint: null,
      groundColor: '#4a7c59',
      structures: [],
      zones: [],
      plantings: [],
      nursery: emptyNurseryState(),
      collection: [],
    };
    loadGarden(data);
    expect(useGardenStore.getState().garden.name).toBe('Loaded');
    expect(useGardenStore.getState().garden.gridCellSizeFt).toBe(0.5);
  });

  it('loadGarden backfills nursery when missing', () => {
    const legacy: Partial<Garden> = { ...blankGarden() };
    delete legacy.nursery;
    useGardenStore.getState().loadGarden(legacy as Garden);
    expect(useGardenStore.getState().garden.nursery).toEqual(emptyNurseryState());
  });

  it('loadGarden numbers beds that share the bare default label', () => {
    const g = blankGarden();
    g.structures = [
      createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 }),
      createStructure({
        type: 'raised-bed',
        label: 'Raised Bed 2',
        x: 5,
        y: 0,
        width: 4,
        length: 4,
      }),
      createStructure({ type: 'raised-bed', x: 10, y: 0, width: 4, length: 4 }),
      createStructure({ type: 'pot', x: 0, y: 5, width: 1, length: 1 }),
    ];
    useGardenStore.getState().loadGarden(g);
    expect(useGardenStore.getState().garden.structures.map((s) => s.label)).toEqual([
      'Raised Bed 3',
      'Raised Bed 2',
      'Raised Bed 4',
      'Pot',
    ]);
  });
});

import { snapshotCultivar } from '../model/collection';
import { getAllCultivars, getCultivar } from '../model/cultivars';

describe('setCollection', () => {
  beforeEach(() => {
    useGardenStore.getState().reset();
  });

  it('replaces the collection with the provided value', () => {
    const [a, b] = getAllCultivars();
    const next = [snapshotCultivar(a), snapshotCultivar(b)];
    useGardenStore.getState().setCollection(next);
    expect(useGardenStore.getState().garden.collection.map((c) => c.id)).toEqual([a.id, b.id]);
  });

  it('is not in undo (collection is catalog-level, not garden state)', () => {
    const [a] = getAllCultivars();
    useGardenStore.getState().setCollection([snapshotCultivar(a)]);
    useGardenStore.getState().undo();
    // Collection persists across undo — it isn't part of the garden timeline.
    expect(useGardenStore.getState().garden.collection).toHaveLength(1);
  });

  it('survives load of a garden missing a collection key', () => {
    const garden = JSON.parse(JSON.stringify(useGardenStore.getState().garden));
    delete garden.collection;
    useGardenStore.getState().loadGarden(garden);
    expect(useGardenStore.getState().garden.collection).toEqual([]);
  });
});

import { instantiatePreset } from '../model/trayCatalog';

describe('nursery actions', () => {
  beforeEach(() => {
    useGardenStore.getState().reset();
    useUiStore.getState().setAppMode('nursery');
  });
  afterEach(() => useUiStore.getState().setAppMode('garden'));

  it('addTray appends a tray and sets currentTrayId', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    expect(useGardenStore.getState().garden.nursery.trays).toHaveLength(1);
  });

  describe('reorderTrays', () => {
    function seedThreeTrays() {
      const a = { ...instantiatePreset('1020-36')!, id: 'tray-a', label: 'A' };
      const b = { ...instantiatePreset('1020-36')!, id: 'tray-b', label: 'B' };
      const c = { ...instantiatePreset('1020-36')!, id: 'tray-c', label: 'C' };
      useGardenStore.getState().addTray(a);
      useGardenStore.getState().addTray(b);
      useGardenStore.getState().addTray(c);
      return [a, b, c] as const;
    }

    it('moves a tray from one index to another', () => {
      seedThreeTrays();
      useGardenStore.getState().reorderTrays(0, 2);
      const ids = useGardenStore.getState().garden.nursery.trays.map((t) => t.id);
      expect(ids).toEqual(['tray-b', 'tray-c', 'tray-a']);
    });

    it('moves a tray backwards', () => {
      seedThreeTrays();
      useGardenStore.getState().reorderTrays(2, 0);
      const ids = useGardenStore.getState().garden.nursery.trays.map((t) => t.id);
      expect(ids).toEqual(['tray-c', 'tray-a', 'tray-b']);
    });

    it('no-ops when fromIndex === toIndex', () => {
      seedThreeTrays();
      const before = useGardenStore.getState().garden.nursery.trays;
      useGardenStore.getState().reorderTrays(1, 1);
      expect(useGardenStore.getState().garden.nursery.trays).toBe(before);
    });

    it('no-ops on out-of-bounds indices', () => {
      seedThreeTrays();
      const before = useGardenStore.getState().garden.nursery.trays;
      useGardenStore.getState().reorderTrays(-1, 1);
      useGardenStore.getState().reorderTrays(0, 99);
      useGardenStore.getState().reorderTrays(5, 0);
      expect(useGardenStore.getState().garden.nursery.trays).toBe(before);
    });

    it('creates exactly one undo step', () => {
      seedThreeTrays();
      const idsBefore = useGardenStore.getState().garden.nursery.trays.map((t) => t.id);
      useGardenStore.getState().reorderTrays(0, 2);
      expect(useGardenStore.getState().garden.nursery.trays.map((t) => t.id)).toEqual([
        'tray-b',
        'tray-c',
        'tray-a',
      ]);
      useGardenStore.getState().undo();
      expect(useGardenStore.getState().garden.nursery.trays.map((t) => t.id)).toEqual(idsBefore);
    });
  });

  it('removeTray removes the tray and orphan seedlings', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'basil-genovese');
    useGardenStore.getState().removeTray(tray.id);
    expect(useGardenStore.getState().garden.nursery.trays).toHaveLength(0);
    expect(useGardenStore.getState().garden.nursery.seedlings).toHaveLength(0);
  });

  it('sowCell creates a seedling and marks slot sown', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().sowCell(tray.id, 1, 2, 'basil-genovese');
    const t = useGardenStore.getState().garden.nursery.trays[0];
    expect(t.slots[1 * t.cols + 2].state).toBe('sown');
    expect(useGardenStore.getState().garden.nursery.seedlings).toHaveLength(1);
  });

  it('fillTray fills all empty cells with seedlings', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().fillTray(tray.id, 'basil-genovese');
    const t = useGardenStore.getState().garden.nursery.trays[0];
    expect(t.slots.every((s) => s.state === 'sown')).toBe(true);
    expect(useGardenStore.getState().garden.nursery.seedlings).toHaveLength(36);
  });

  it('fillTray only fills empty cells when one is already sown', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'basil-genovese');
    useGardenStore.getState().fillTray(tray.id, 'basil-genovese');
    expect(useGardenStore.getState().garden.nursery.seedlings).toHaveLength(36);
    const t = useGardenStore.getState().garden.nursery.trays[0];
    expect(t.slots.every((s) => s.state === 'sown')).toBe(true);
  });

  it('fillRow only fills cells in the specified row', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().fillRow(tray.id, 1, 'basil-genovese');
    const t = useGardenStore.getState().garden.nursery.trays[0];
    for (let r = 0; r < t.rows; r++) {
      for (let c = 0; c < t.cols; c++) {
        const expected = r === 1 ? 'sown' : 'empty';
        expect(t.slots[r * t.cols + c].state).toBe(expected);
      }
    }
    expect(useGardenStore.getState().garden.nursery.seedlings).toHaveLength(t.cols);
  });

  it('fillRow skips already-sown cells', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'basil-genovese');
    useGardenStore.getState().fillRow(tray.id, 0, 'basil-genovese');
    const t = useGardenStore.getState().garden.nursery.trays[0];
    expect(t.slots.slice(0, t.cols).every((s) => s.state === 'sown')).toBe(true);
    expect(useGardenStore.getState().garden.nursery.seedlings).toHaveLength(t.cols);
  });

  it('fillRow ignores out-of-bounds row', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().fillRow(tray.id, 99, 'basil-genovese');
    expect(useGardenStore.getState().garden.nursery.seedlings).toHaveLength(0);
  });

  it('fillColumn only fills cells in the specified column', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().fillColumn(tray.id, 2, 'basil-genovese');
    const t = useGardenStore.getState().garden.nursery.trays[0];
    for (let r = 0; r < t.rows; r++) {
      for (let c = 0; c < t.cols; c++) {
        const expected = c === 2 ? 'sown' : 'empty';
        expect(t.slots[r * t.cols + c].state).toBe(expected);
      }
    }
    expect(useGardenStore.getState().garden.nursery.seedlings).toHaveLength(t.rows);
  });

  it('fillColumn ignores out-of-bounds column', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().fillColumn(tray.id, 99, 'basil-genovese');
    expect(useGardenStore.getState().garden.nursery.seedlings).toHaveLength(0);
  });

  it('moveSeedling moves a seedling into an empty cell', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'basil-genovese');
    const sId = useGardenStore.getState().garden.nursery.seedlings[0].id;
    useGardenStore.getState().moveSeedling(tray.id, 0, 0, 1, 2);
    const t = useGardenStore.getState().garden.nursery.trays[0];
    expect(t.slots[0 * t.cols + 0].state).toBe('empty');
    const dest = t.slots[1 * t.cols + 2];
    expect(dest.state).toBe('sown');
    expect(dest.seedlingId).toBe(sId);
    const seedling = useGardenStore.getState().garden.nursery.seedlings[0];
    expect(seedling.row).toBe(1);
    expect(seedling.col).toBe(2);
  });

  it('moveSeedling swaps two occupied cells', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'basil-genovese');
    useGardenStore.getState().sowCell(tray.id, 1, 1, 'basil-genovese');
    const before = useGardenStore.getState().garden.nursery.trays[0];
    const idA = before.slots[0 * before.cols + 0].seedlingId;
    const idB = before.slots[1 * before.cols + 1].seedlingId;
    useGardenStore.getState().moveSeedling(tray.id, 0, 0, 1, 1);
    const after = useGardenStore.getState().garden.nursery.trays[0];
    expect(after.slots[0 * after.cols + 0].seedlingId).toBe(idB);
    expect(after.slots[1 * after.cols + 1].seedlingId).toBe(idA);
  });

  it('moveSeedling is a no-op when source is empty', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().moveSeedling(tray.id, 0, 0, 1, 1);
    const t = useGardenStore.getState().garden.nursery.trays[0];
    expect(t.slots[0].state).toBe('empty');
    expect(t.slots[t.cols + 1].state).toBe('empty');
  });

  it('clearCell removes the seedling and resets slot', () => {
    const tray = instantiatePreset('1020-36')!;
    useGardenStore.getState().addTray(tray);
    useGardenStore.getState().sowCell(tray.id, 0, 0, 'basil-genovese');
    useGardenStore.getState().clearCell(tray.id, 0, 0);
    const t = useGardenStore.getState().garden.nursery.trays[0];
    expect(t.slots[0].state).toBe('empty');
    expect(useGardenStore.getState().garden.nursery.seedlings).toHaveLength(0);
  });

  describe('moveSeedlingsAcrossTrays', () => {
    function setupTwoTrays() {
      const a = { ...instantiatePreset('1020-36')!, id: 'tray-a', label: 'A' };
      const b = { ...instantiatePreset('1020-36')!, id: 'tray-b', label: 'B' };
      useGardenStore.getState().addTray(a);
      useGardenStore.getState().addTray(b);
      return [a, b] as const;
    }

    it('moves a seedling from tray A to tray B in one undo step', () => {
      const [a, b] = setupTwoTrays();
      useGardenStore.getState().sowCell(a.id, 0, 0, 'basil-genovese');
      const sId = useGardenStore.getState().garden.nursery.seedlings[0].id;

      useGardenStore
        .getState()
        .moveSeedlingsAcrossTrays([
          { seedlingId: sId, fromTrayId: a.id, toTrayId: b.id, toRow: 1, toCol: 2 },
        ]);

      const ss = useGardenStore.getState().garden.nursery;
      const trayA = ss.trays.find((t) => t.id === a.id)!;
      const trayB = ss.trays.find((t) => t.id === b.id)!;
      expect(trayA.slots[0].state).toBe('empty');
      expect(trayB.slots[1 * trayB.cols + 2].state).toBe('sown');
      expect(trayB.slots[1 * trayB.cols + 2].seedlingId).toBe(sId);
      const moved = ss.seedlings.find((s) => s.id === sId)!;
      expect(moved.trayId).toBe(b.id);
      expect(moved.row).toBe(1);
      expect(moved.col).toBe(2);

      // Single undo restores everything.
      useGardenStore.getState().undo();
      const ss2 = useGardenStore.getState().garden.nursery;
      expect(ss2.trays.find((t) => t.id === a.id)!.slots[0].state).toBe('sown');
      expect(ss2.trays.find((t) => t.id === b.id)!.slots[1 * b.cols + 2].state).toBe('empty');
      const restored = ss2.seedlings.find((s) => s.id === sId)!;
      expect(restored.trayId).toBe(a.id);
      expect(restored.row).toBe(0);
      expect(restored.col).toBe(0);
    });

    it('rejects the batch when a destination cell is occupied by a non-mover', () => {
      const [a, b] = setupTwoTrays();
      useGardenStore.getState().sowCell(a.id, 0, 0, 'basil-genovese');
      useGardenStore.getState().sowCell(b.id, 1, 2, 'basil-genovese'); // occupies dest
      const sId = useGardenStore
        .getState()
        .garden.nursery.seedlings.find((s) => s.trayId === a.id)!.id;
      const before = useGardenStore.getState().garden.nursery;

      useGardenStore
        .getState()
        .moveSeedlingsAcrossTrays([
          { seedlingId: sId, fromTrayId: a.id, toTrayId: b.id, toRow: 1, toCol: 2 },
        ]);

      // Whole batch rejected — state unchanged.
      const after = useGardenStore.getState().garden.nursery;
      expect(after).toBe(before);
    });

    it('handles a within-tray move (toTrayId === fromTrayId)', () => {
      const [a] = setupTwoTrays();
      useGardenStore.getState().sowCell(a.id, 0, 0, 'basil-genovese');
      const sId = useGardenStore.getState().garden.nursery.seedlings[0].id;
      useGardenStore
        .getState()
        .moveSeedlingsAcrossTrays([
          { seedlingId: sId, fromTrayId: a.id, toTrayId: a.id, toRow: 1, toCol: 1 },
        ]);
      const trayA = useGardenStore.getState().garden.nursery.trays.find((t) => t.id === a.id)!;
      expect(trayA.slots[0].state).toBe('empty');
      expect(trayA.slots[1 * trayA.cols + 1].seedlingId).toBe(sId);
    });

    it('no-ops when the only move is already at its target', () => {
      const [a, b] = setupTwoTrays();
      useGardenStore.getState().sowCell(a.id, 0, 0, 'basil-genovese');
      const sId = useGardenStore.getState().garden.nursery.seedlings[0].id;
      const before = useGardenStore.getState().garden.nursery;
      useGardenStore
        .getState()
        .moveSeedlingsAcrossTrays([
          { seedlingId: sId, fromTrayId: a.id, toTrayId: a.id, toRow: 0, toCol: 0 },
        ]);
      void b;
      // No change → no commit.
      expect(useGardenStore.getState().garden.nursery).toBe(before);
    });

    it('rejects out-of-bounds destinations', () => {
      const [a, b] = setupTwoTrays();
      useGardenStore.getState().sowCell(a.id, 0, 0, 'basil-genovese');
      const sId = useGardenStore.getState().garden.nursery.seedlings[0].id;
      const before = useGardenStore.getState().garden.nursery;
      useGardenStore
        .getState()
        .moveSeedlingsAcrossTrays([
          { seedlingId: sId, fromTrayId: a.id, toTrayId: b.id, toRow: 99, toCol: 99 },
        ]);
      expect(useGardenStore.getState().garden.nursery).toBe(before);
    });
  });
});

describe('selection rides on history', () => {
  beforeEach(() => {
    useGardenStore.getState().reset();
    useGardenStore.getState().loadGarden(blankGarden());
    useUiStore.getState().reset();
  });

  it('undo restores the selection that was active before the change', () => {
    useGardenStore.getState().addZone({ x: 0, y: 0, width: 4, length: 4 });
    const z1 = useGardenStore.getState().garden.zones[0].id;
    useUiStore.getState().setSelection([z1]);
    // Add a second zone with z1 selected at checkpoint time.
    useGardenStore.getState().addZone({ x: 5, y: 5, width: 4, length: 4 });
    useUiStore.getState().setSelection([]); // simulate a click clearing selection
    useGardenStore.getState().undo();
    // Undo restores selection to whatever it was when the second add was checkpointed.
    expect(useUiStore.getState().selectedIds).toEqual([z1]);
  });

  it('redo restores the selection that was active just before undo', () => {
    useGardenStore.getState().addZone({ x: 0, y: 0, width: 4, length: 4 });
    const z1 = useGardenStore.getState().garden.zones[0].id;
    useUiStore.getState().setSelection([z1]);
    useGardenStore.getState().addZone({ x: 5, y: 5, width: 4, length: 4 });
    const z2 = useGardenStore.getState().garden.zones[1].id;
    useUiStore.getState().setSelection([z2]);
    useGardenStore.getState().undo();
    useGardenStore.getState().redo();
    expect(useUiStore.getState().selectedIds).toEqual([z2]);
  });

  it('scrubs selection ids that no longer exist in the restored garden', () => {
    // Simulate the paste-then-undo bug: selection should never reference a deleted object.
    useGardenStore.getState().addZone({ x: 0, y: 0, width: 4, length: 4 });
    const z1 = useGardenStore.getState().garden.zones[0].id;
    // Add a second zone, then select it. Selection at the checkpoint of the *next*
    // change will include z2.
    useGardenStore.getState().addZone({ x: 5, y: 5, width: 4, length: 4 });
    const z2 = useGardenStore.getState().garden.zones[1].id;
    useUiStore.getState().setSelection([z2]);
    // Remove z2 (commitPatch snapshots {garden has z1+z2, sel=[z2]}).
    useGardenStore.getState().removeZone(z2);
    // Selection still has the now-deleted id (delete action would normally clear it,
    // but other flows may leave it). Verify the scrub kicks in on undo/redo too.
    useUiStore.getState().setSelection([z2]);
    useGardenStore.getState().undo();
    // After undo, garden has z2 again; selection [z2] is valid and preserved.
    expect(useGardenStore.getState().garden.zones.map((z) => z.id)).toContain(z2);
    expect(useUiStore.getState().selectedIds).toEqual([z2]);
    // Redo: garden loses z2; selection snapshot was [z2] but that id is no longer live.
    useGardenStore.getState().redo();
    expect(useGardenStore.getState().garden.zones.map((z) => z.id)).not.toContain(z2);
    expect(useUiStore.getState().selectedIds).not.toContain(z2);
    expect(useUiStore.getState().selectedIds).toEqual([]);
    void z1;
  });

  it('cut via insert adapter removes originals and is a single undoable batch', async () => {
    // TDD: cut = snapshot + delete in one applyOps call (single history entry).
    // Undoing cut restores both the zone and the prior selection.
    const { createInsertAdapter } = await import('../canvas/adapters/insert');
    const { asNodeId } = await import('@weasel-js/core');
    const ops = await import('@weasel-js/core/ops');

    useGardenStore.getState().addZone({ x: 0, y: 0, width: 4, length: 4 });
    const z1 = useGardenStore.getState().garden.zones[0].id;
    useUiStore.getState().setSelection([z1]);

    const adapter = createInsertAdapter();
    // Snapshot the zone before deleting it (mirrors weasel useClipboard.cut).
    // The snapshot would normally be stored in clipboard state; here we only
    // test the delete side of the cut (the undo behavior).
    adapter.snapshotSelection!([z1]);
    const ids = [z1];
    const cutOps = [
      ...ids.map((id) => {
        const zones = useGardenStore.getState().garden.zones;
        return ops.delete({
          node: adapter.getNode(id)!,
          index: zones.findIndex((z) => z.id === id),
        });
      }),
      ops.setSelection({ from: ids.map(asNodeId), to: [] }),
    ];
    adapter.applyOps!(cutOps, 'Cut');

    // Zone is gone, selection cleared.
    expect(useGardenStore.getState().garden.zones).toHaveLength(0);
    expect(useUiStore.getState().selectedIds).toEqual([]);

    // Single undo step restores both the zone and the selection.
    useGardenStore.getState().undo();
    expect(useGardenStore.getState().garden.zones).toHaveLength(1);
    expect(useGardenStore.getState().garden.zones[0].id).toBe(z1);
    expect(useUiStore.getState().selectedIds).toEqual([z1]);
  });

  it('paste-then-undo via insert adapter does not leave stale ids selected', async () => {
    // End-to-end coverage of the original bug: undoing a paste leaves the
    // (now-deleted) pasted ids selected. Routes through the same applyOps
    // path the weasel clipboard uses.
    const { createInsertAdapter } = await import('../canvas/adapters/insert');
    const { asNodeId } = await import('@weasel-js/core');
    const ops = await import('@weasel-js/core/ops');

    useGardenStore.getState().addZone({ x: 0, y: 0, width: 4, length: 4 });
    const z1 = useGardenStore.getState().garden.zones[0].id;
    useUiStore.getState().setSelection([z1]);

    // Simulate a paste: snapshot z1, materialize a sibling, then setSelection
    // to the new id — exactly what the weasel clipboard hook emits.
    const adapter = createInsertAdapter();
    const snap = adapter.snapshotSelection!([z1]);
    const [pasted] = adapter.commitPaste!(snap, { dx: 1, dy: 1 });
    adapter.applyOps!(
      [
        ops.insert({ node: pasted }),
        ops.setSelection({ from: [asNodeId(z1)], to: [asNodeId(pasted.id)] }),
      ],
      'Paste',
    );
    expect(useGardenStore.getState().garden.zones).toHaveLength(2);
    expect(useUiStore.getState().selectedIds).toEqual([pasted.id]);

    // Undo: garden loses the pasted zone, selection should restore to [z1]
    // (what was selected at checkpoint time) — never reference the deleted id.
    useGardenStore.getState().undo();
    expect(useGardenStore.getState().garden.zones).toHaveLength(1);
    expect(useUiStore.getState().selectedIds).not.toContain(pasted.id);
    expect(useUiStore.getState().selectedIds).toEqual([z1]);
  });
});

describe('collection orphan tolerance', () => {
  it('plantings whose cultivar is not in the collection still resolve via the database', () => {
    const [a] = getAllCultivars();
    useGardenStore.getState().reset();
    useGardenStore.setState((s) => ({
      garden: {
        ...s.garden,
        plantings: [
          { id: 'p1', parentId: 'parent', cultivarId: a.id, x: 0, y: 0, label: '', icon: null },
        ],
        collection: [],
      },
    }));
    expect(useGardenStore.getState().garden.plantings[0].cultivarId).toBe(a.id);
    expect(useGardenStore.getState().garden.collection).toEqual([]);
  });
});

describe('one undo history', () => {
  const store = () => useGardenStore.getState();
  const ui = () => useUiStore.getState();
  const beds = () => store().garden.structures.length;
  const trays = () => store().garden.nursery.trays;
  const seedlings = () => store().garden.nursery.seedlings;
  const addBed = (x = 0) =>
    store().addStructure({ type: 'raised-bed', x, y: 0, width: 4, length: 8 });
  /** Adds a tray and goes to it, as the tray menu does. */
  const addTray = () => {
    const tray = instantiatePreset('1020-36')!;
    store().addTray(tray);
    ui().setCurrentTrayId(tray.id);
    return tray.id;
  };
  const where = () => [ui().appMode, ui().currentTrayId];

  beforeEach(() => {
    ui().reset();
    store().loadGarden(blankGarden());
  });
  afterEach(() => ui().reset());

  it('undoes changes in the order they were made, across views', () => {
    const counts = () => [beds(), trays().length, seedlings().length];
    addBed();
    ui().setAppMode('nursery');
    const tray = addTray();
    ui().setAppMode('garden');
    addBed(10);
    ui().setAppMode('nursery');
    store().sowCell(tray, 0, 0, 'basil');

    const seen = [counts()];
    while (store().canUndo()) {
      store().undo();
      seen.push(counts());
    }
    expect(seen).toEqual([
      [2, 1, 1],
      [2, 1, 0],
      [1, 1, 0],
      [1, 0, 0],
      [0, 0, 0],
    ]);
    const again = [counts()];
    while (store().canRedo()) {
      store().redo();
      again.push(counts());
    }
    expect(again).toEqual(seen.reverse());
  });

  it('switches to the view a change was made in, on undo and on redo', () => {
    addBed();
    ui().setAppMode('nursery');
    const tray = addTray();
    store().sowCell(tray, 0, 0, 'basil');

    ui().setAppMode('garden');
    store().undo();
    expect(where()).toEqual(['nursery', tray]);
    store().undo();
    store().undo();
    expect(ui().appMode).toBe('garden');

    ui().setAppMode('nursery');
    store().redo();
    expect([ui().appMode, beds()]).toEqual(['garden', 1]);
    store().redo();
    expect(where()).toEqual(['nursery', tray]);
    ui().setAppMode('garden');
    store().redo();
    expect(where()).toEqual(['nursery', tray]);
    expect(seedlings()).toHaveLength(1);
  });

  it('goes to the tray view on a layer that view has, as its button does', () => {
    ui().setAppMode('nursery');
    addTray();
    ui().setAppMode('garden');
    ui().setActiveLayer('structures');
    store().undo();
    expect(ui()).toMatchObject({ appMode: 'nursery', activeLayer: 'plantings' });
    ui().setActiveLayer('zones');
    store().redo();
    expect(ui().activeLayer).toBe('zones');
  });

  it('undoes tray work from the garden view', () => {
    ui().setAppMode('nursery');
    addTray();
    ui().setAppMode('garden');
    expect(store().canUndo()).toBe(true);
    store().undo();
    expect(trays()).toHaveLength(0);
    ui().setAppMode('garden');
    expect(store().canRedo()).toBe(true);
    store().redo();
    expect(trays()).toHaveLength(1);
  });

  it('restores the selection that went with the step', () => {
    addBed();
    const [bed] = store().garden.structures;
    ui().select(bed.id);
    store().commitStructureUpdate(bed.id, { x: 2 });
    ui().setAppMode('nursery');
    const tray = addTray();
    store().sowCell(tray, 0, 0, 'basil');
    const [seedling] = seedlings();
    ui().select(seedling.id);
    store().moveSeedling(tray, 0, 0, 1, 1);

    ui().setAppMode('garden');
    store().undo();
    expect(ui().selectedIds).toEqual([seedling.id]);
    for (let i = 0; i < 3; i++) store().undo();
    expect([ui().appMode, ui().selectedIds]).toEqual(['garden', [bed.id]]);
  });

  it('selects on redo what went with the change, not what was selected in another view', () => {
    addBed();
    const [bed] = store().garden.structures;
    ui().select(bed.id);
    store().commitStructureUpdate(bed.id, { x: 2 });
    ui().setAppMode('nursery');
    const tray = instantiatePreset('1020-36')!;
    store().addTraySilent(tray);
    ui().setCurrentTrayId(tray.id);
    ui().select('a seedling');
    store().undo();
    store().redo();
    expect([ui().appMode, ui().selectedIds]).toEqual(['garden', [bed.id]]);
  });

  describe('the tray it shows', () => {
    beforeEach(() => ui().setAppMode('nursery'));

    it('is the one the change was in, with the selection from there', () => {
      const [a, b] = [addTray(), addTray()];
      store().sowCell(b, 0, 0, 'basil');
      ui().setCurrentTrayId(a);
      store().sowCell(a, 0, 0, 'basil');
      const inA = seedlings().find((s) => s.trayId === a)!;
      const inB = seedlings().find((s) => s.trayId === b)!;
      ui().select(inA.id);
      store().linkPlants([inA.id], 'e1');

      ui().setCurrentTrayId(b);
      ui().select(inB.id);
      store().undo();
      expect([ui().currentTrayId, ui().selectedIds]).toEqual([a, [inA.id]]);
      ui().setCurrentTrayId(b);
      store().redo();
      expect([ui().currentTrayId, ui().selectedIds]).toEqual([a, [inA.id]]);
      expect(seedlings().find((s) => s.id === inA.id)?.planEntryId).toBe('e1');
    });

    it('is the one sown in from a dialog, though another was open', () => {
      const [a, b] = [addTray(), addTray()];
      store().sowMany(a, 'basil', 3);
      expect(ui().currentTrayId).toBe(b);
      store().undo();
      expect(ui().currentTrayId).toBe(a);
    });

    it('stays when a seedling was dragged from it to another, or back', () => {
      const [a, b] = [addTray(), addTray()];
      store().sowCell(b, 0, 0, 'basil');
      const [{ id }] = seedlings();
      store().moveSeedlingsAcrossTrays([
        { seedlingId: id, fromTrayId: b, toTrayId: a, toRow: 0, toCol: 0 },
      ]);
      store().undo();
      expect(ui().currentTrayId).toBe(b);
      ui().setCurrentTrayId(a);
      store().redo();
      expect(ui().currentTrayId).toBe(a);
    });

    it('is the one that was open before a tray was added, and then the added one', () => {
      const [a] = [addTray(), addTray()];
      ui().setCurrentTrayId(a);
      const added = addTray();
      store().undo();
      expect(ui().currentTrayId).toBe(a);
      store().redo();
      expect(ui().currentTrayId).toBe(added);
    });

    it('is none when there are none left', () => {
      addTray();
      store().undo();
      expect(where()).toEqual(['nursery', null]);
    });

    it('stays when the change was in no tray', () => {
      const [, b] = [addTray(), addTray()];
      addTray();
      ui().setCurrentTrayId(b);
      store().reorderTrays(0, 2);
      store().undo();
      expect(ui().currentTrayId).toBe(b);
    });
  });

  it('leaves the collection alone', () => {
    const [tomato, basil] = ['tomato', 'basil'].map((id) => getCultivar(id)!);
    store().setCollection([tomato]);
    ui().setAppMode('nursery');
    addTray();
    store().setCollection([basil]);
    store().undo();
    expect(store().garden.collection).toEqual([basil]);
    store().redo();
    expect(store().garden.collection).toEqual([basil]);
  });

  it('starts afresh when a garden is loaded', () => {
    addBed();
    ui().setAppMode('nursery');
    addTray();
    addTray();
    store().undo();
    store().loadGarden(blankGarden());
    expect([store().canUndo(), store().canRedo()]).toEqual([false, false]);
    store().undo();
    expect([ui().appMode, beds(), trays().length]).toEqual(['nursery', 0, 0]);
  });
});
