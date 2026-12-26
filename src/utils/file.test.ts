import { afterEach, describe, expect, it } from 'vitest';
import { type Cultivar, getCultivar, setCustomCultivars } from '../model/cultivars';
import { createSeedling, createTray, emptyNurseryState, setCell } from '../model/nursery';
import type { Garden, Planting, Structure, Zone } from '../model/types';
import { createGarden } from '../model/types';
import { blankGarden } from '../store/gardenStore';
import { autosave, deserializeGarden, loadAutosave, serializeGarden } from './file';

// Minimal valid model literals (mirrors src/scene/gardenConverters.test.ts helpers).
function struct(p: Partial<Structure> & Pick<Structure, 'id'>): Structure {
  return {
    type: 'raised-bed',
    shape: 'rectangle',
    x: 0,
    y: 0,
    width: 4,
    length: 8,
    rotation: 0,
    color: '#aaa',
    label: '',
    zIndex: 0,
    parentId: null,
    groupId: null,
    snapToGrid: true,
    surface: false,
    container: true,
    fill: null,
    layout: null,
    wallThicknessFt: 0.5,
    clipChildren: false,
    ...p,
  };
}
function plant(p: Partial<Planting> & Pick<Planting, 'id' | 'parentId'>): Planting {
  return { cultivarId: 'tomato', x: 1, y: 1, label: '', icon: null, ...p };
}
function zone(p: Partial<Zone> & Pick<Zone, 'id'>): Zone {
  return {
    x: 0,
    y: 0,
    width: 4,
    length: 4,
    color: '#aaa',
    label: '',
    zIndex: 0,
    parentId: null,
    soilType: null,
    sunExposure: null,
    layout: null,
    pattern: null,
    ...p,
  };
}

describe('serializeGarden', () => {
  it('serializes to JSON string', () => {
    const garden = createGarden({ name: 'Test', widthFt: 20, lengthFt: 15 });
    const json = serializeGarden(garden);
    const parsed = JSON.parse(json);
    expect(parsed.name).toBe('Test');
    expect(parsed.version).toBe(1);
  });
});

describe('deserializeGarden', () => {
  it('deserializes valid JSON', () => {
    const garden = createGarden({ name: 'Test', widthFt: 20, lengthFt: 15 });
    const json = serializeGarden(garden);
    const result = deserializeGarden(json);
    expect(result.name).toBe('Test');
    expect(result.widthFt).toBe(20);
  });
  it('throws on invalid JSON', () => {
    expect(() => deserializeGarden('not json')).toThrow();
  });
  it('throws on missing required fields', () => {
    expect(() => deserializeGarden(JSON.stringify({ name: 'test' }))).toThrow();
  });
  it('backfills nursery when missing from legacy save', () => {
    const garden = createGarden({ name: 'Legacy', widthFt: 20, lengthFt: 15 });
    const json = serializeGarden(garden);
    const parsed = JSON.parse(json);
    delete parsed.nursery;
    const result = deserializeGarden(JSON.stringify(parsed));
    expect(result.nursery).toEqual(emptyNurseryState());
  });
  it('migrates legacy `seedStarting` field to `nursery`', () => {
    const garden = createGarden({ name: 'Legacy', widthFt: 20, lengthFt: 15 });
    const json = serializeGarden(garden);
    const parsed = JSON.parse(json);
    // Simulate a pre-rename save file by moving nursery → seedStarting on disk.
    parsed.seedStarting = parsed.nursery;
    delete parsed.nursery;
    parsed.seedStarting.trays.push({
      id: 'legacy-tray',
      label: 't',
      rows: 1,
      cols: 1,
      cellSize: 'small',
      cellPitchIn: 1.1,
      widthIn: 1.8,
      heightIn: 1.8,
      slots: [{ state: 'empty', seedlingId: null }],
    });
    const result = deserializeGarden(JSON.stringify(parsed));
    expect(result.nursery.trays).toHaveLength(1);
    expect(result.nursery.trays[0].id).toBe('legacy-tray');
    // The legacy key must not survive.
    expect((result as unknown as { seedStarting?: unknown }).seedStarting).toBeUndefined();
  });
  it('strips builtin cultivars from collection on serialize, re-hydrates on deserialize', () => {
    const garden = createGarden({ name: 'T', widthFt: 10, lengthFt: 10 });
    const cabbage = getCultivar('cabbage.red');
    const tomato = getCultivar('tomato.brandywine');
    if (!cabbage || !tomato) throw new Error('test fixtures missing in cultivars database');
    garden.collection = [cabbage, tomato];

    const json = serializeGarden(garden);
    // Disk shape: builtin entries are id-only refs (no iconImage bloat).
    const onDisk = JSON.parse(json);
    expect(onDisk.collection).toEqual([{ id: 'cabbage.red' }, { id: 'tomato.brandywine' }]);
    expect(json).not.toContain('data:image');

    // Round-trip: collection comes back as full Cultivar[].
    const restored = deserializeGarden(json);
    expect(restored.collection.map((c) => c.id)).toEqual(['cabbage.red', 'tomato.brandywine']);
    expect(restored.collection[0].iconBgColor).toBe(cabbage.iconBgColor);
  });

  it('preserves custom (non-builtin) cultivars inline on disk', () => {
    const garden = createGarden({ name: 'T', widthFt: 10, lengthFt: 10 });
    const custom = {
      id: 'tomato.my-special',
      speciesId: 'tomato',
      name: 'Tomato, My Special',
      category: 'fruits' as const,
      taxonomicName: 'Solanum lycopersicum',
      variety: 'My Special',
      color: '#abcdef',
      footprintFt: 1,
      spacingFt: 2,
      heightFt: 6,
      heightFtOverride: undefined,
      climber: false,
      iconImage: null,
      iconBgColor: null,
      // Files saved before the Plan screen still carry three timing fields that are gone.
      seedStarting: {
        startable: false,
        cellSize: 'medium' as const,
        daysToGerminate: null,
        weeksToTransplant: null,
        weeksBeforeLastFrost: null,
        sowDepthIn: null,
        lightOnGermination: null,
        bottomHeat: null,
        notes: null,
      },
    };
    garden.collection = [custom];
    const json = serializeGarden(garden);
    const onDisk = JSON.parse(json);
    expect(onDisk.collection[0].color).toBe('#abcdef');
    const restored = deserializeGarden(json);
    expect(restored.collection[0].id).toBe('tomato.my-special');
    expect(restored.collection[0].color).toBe('#abcdef');
  });

  it('accepts legacy files where collection holds full Cultivar objects (id matches builtin)', () => {
    const garden = createGarden({ name: 'T', widthFt: 10, lengthFt: 10 });
    const cabbage = getCultivar('cabbage.red')!;
    const legacy = JSON.parse(serializeGarden(garden));
    legacy.collection = [cabbage]; // pre-projection shape
    const restored = deserializeGarden(JSON.stringify(legacy));
    expect(restored.collection.map((c) => c.id)).toEqual(['cabbage.red']);
    expect(restored.collection[0].iconBgColor).toBe(cabbage.iconBgColor);
  });

  it('strips dead legacy fields (arrangement, trellisEdge, pattern) from structures on load, strips arrangement from zones, but preserves pattern on zones', () => {
    // Hand-built legacy (garden-array) file — no `scene` key → legacy load path.
    const raw = {
      version: 1,
      name: 'Legacy',
      widthFt: 20,
      lengthFt: 15,
      collection: [],
      // A structure carrying dead legacy fields that must be stripped.
      structures: [
        {
          id: 'legacy-s',
          type: 'raised-bed',
          x: 0,
          y: 0,
          width: 4,
          length: 8,
          rotation: 0,
          color: '#888',
          label: null,
          zIndex: 0,
          parentId: null,
          groupId: null,
          snapToGrid: true,
          surface: false,
          container: false,
          fill: null,
          layout: null,
          wallThicknessFt: 0,
          clipChildren: true,
          // Legacy fields that should be stripped:
          arrangement: 'grid',
          trellisEdge: 'north',
          pattern: 'stripes',
        },
      ],
      // A zone with a real `pattern` field that must be preserved, and a dead
      // `arrangement` field that must be stripped.
      zones: [
        {
          id: 'zone-z',
          x: 0,
          y: 0,
          width: 4,
          length: 4,
          color: '#aaa',
          label: null,
          zIndex: 0,
          parentId: null,
          soilType: null,
          sunExposure: null,
          layout: null,
          pattern: 'dots',
          arrangement: 'legacy-dead-field',
        },
      ],
      plantings: [],
    };
    const result = deserializeGarden(JSON.stringify(raw));
    const s = result.structures.find((x) => x.id === 'legacy-s')!;
    expect('arrangement' in s).toBe(false);
    expect('trellisEdge' in s).toBe(false);
    expect('pattern' in s).toBe(false);
    // Zone: arrangement must be stripped, pattern must survive.
    const z = result.zones.find((x) => x.id === 'zone-z')!;
    expect('arrangement' in z).toBe(false);
    expect(z.pattern).toBe('dots');
  });

  it('migrates legacy heightFt → lengthFt on garden, structures, and zones', () => {
    const legacy = {
      version: 1,
      name: 'Legacy',
      widthFt: 20,
      heightFt: 15,
      gridCellSizeFt: 1,
      displayUnit: 'ft',
      groundColor: '#000',
      blueprint: null,
      structures: [{ id: 's1', x: 0, y: 0, width: 4, height: 8, type: 'raised-bed' }],
      zones: [{ id: 'z1', x: 0, y: 0, width: 4, height: 4 }],
      plantings: [],
      collection: [],
    };
    const result = deserializeGarden(JSON.stringify(legacy));
    expect(result.lengthFt).toBe(15);
    expect((result as unknown as { heightFt?: number }).heightFt).toBeUndefined();
    expect(result.structures[0].length).toBe(8);
    expect((result.structures[0] as unknown as { height?: number }).height).toBeUndefined();
    expect(result.zones[0].length).toBe(4);
    expect((result.zones[0] as unknown as { height?: number }).height).toBeUndefined();
  });
});

describe('serializeGarden / deserializeGarden — SerializedScene format (Phase 5)', () => {
  it('writes the new scene format on disk (scene key, no spatial arrays)', () => {
    const g = createGarden({ name: 'New', widthFt: 30, lengthFt: 30 });
    const onDisk = JSON.parse(serializeGarden(g));
    expect(onDisk.scene).toBeDefined();
    expect(onDisk.scene.version).toBe(3);
    expect(onDisk.structures).toBeUndefined();
    expect(onDisk.zones).toBeUndefined();
    expect(onDisk.plantings).toBeUndefined();
    // Non-spatial base still present.
    expect(onDisk.name).toBe('New');
    expect(onDisk.version).toBe(1);
    expect(onDisk.nursery).toBeDefined();
  });

  it('round-trips a garden with nested structures/zones/plantings losslessly', () => {
    const g = createGarden({ name: 'Round', widthFt: 30, lengthFt: 30 });
    g.structures = [
      struct({ id: 's1', x: 1, y: 1, width: 12, length: 12, container: true }),
      struct({ id: 's2', x: 14, y: 14, parentId: 's1' }),
    ];
    g.zones = [zone({ id: 'z1', x: 0, y: 20 })];
    g.plantings = [plant({ id: 'p1', parentId: 's1', x: 2, y: 2 })];

    const restored = deserializeGarden(serializeGarden(g));
    expect(restored.structures.map((s) => s.id).sort()).toEqual(['s1', 's2']);
    expect(restored.zones.map((z) => z.id)).toEqual(['z1']);
    expect(restored.plantings.map((p) => p.id)).toEqual(['p1']);
    // Nested child composes back to its world coords (Phase 2 frame fix).
    expect(restored.structures.find((s) => s.id === 's2')).toMatchObject({ x: 14, y: 14 });
    expect(restored.structures.find((s) => s.id === 's1')).toMatchObject({ x: 1, y: 1 });
  });

  it('loads a version 1 scene save, whose nested poses eric already stored local, in place', () => {
    const g = createGarden({ name: 'Old', widthFt: 30, lengthFt: 30 });
    g.structures = [
      struct({ id: 's1', x: 1, y: 1, width: 12, length: 12, container: true }),
      struct({ id: 's2', x: 4, y: 5, width: 2, length: 2, parentId: 's1', container: true }),
    ];
    g.plantings = [plant({ id: 'p1', parentId: 's2', x: 0.5, y: 0.5 })];
    const onDisk = JSON.parse(serializeGarden(g));
    onDisk.scene.version = 1;
    for (const n of onDisk.scene.nodes) {
      const holds = onDisk.scene.nodes.some((c: { parent?: string }) => c.parent === n.id);
      n.kind = holds ? 'container' : 'leaf';
      delete n.clip;
      if (holds && n.parent) n.clipFromPoseKey = 'eric:none';
    }

    const restored = deserializeGarden(JSON.stringify(onDisk));
    expect(restored.structures.find((s) => s.id === 's2')).toMatchObject({ x: 4, y: 5 });
    expect(restored.plantings.find((p) => p.id === 'p1')).toMatchObject({ x: 0.5, y: 0.5 });
  });
});

describe('autosave — transparent SerializedScene migration', () => {
  function reopen(): Garden | undefined {
    const opened: Garden[] = [];
    loadAutosave((garden) => opened.push(garden));
    return opened[0];
  }

  it('autosave → loadAutosave round-trips the garden', () => {
    const g = createGarden({ name: 'Auto', widthFt: 12, lengthFt: 12 });
    g.structures = [struct({ id: 's1', container: true })];
    g.plantings = [plant({ id: 'p1', parentId: 's1', x: 1, y: 1 })];
    autosave(g);
    const back = reopen();
    expect(back?.name).toBe('Auto');
    expect(back?.structures.map((s) => s.id).sort()).toEqual(g.structures.map((s) => s.id).sort());
    expect(back?.plantings.map((p) => p.id)).toEqual(['p1']);
  });

  it('loadAutosave still reads a legacy garden-array autosave', () => {
    localStorage.setItem(
      'garden-planner-autosave',
      JSON.stringify({
        version: 1,
        name: 'LegacyAuto',
        widthFt: 10,
        lengthFt: 10,
        structures: [],
        zones: [],
        plantings: [],
        collection: [],
      }),
    );
    const back = reopen();
    expect(back?.name).toBe('LegacyAuto');
  });
});

describe('nursery persistence — round-trip after nursery left GardenBase', () => {
  it('round-trips trays + seedlings through serialize/deserialize', () => {
    const g = blankGarden();
    const tray = createTray({ rows: 2, cols: 2, cellSize: 'medium', label: 'A' });
    const seedling = createSeedling({
      cultivarId: 'tomato.brandywine',
      trayId: tray.id,
      row: 0,
      col: 1,
    });
    const sownTray = setCell(tray, 0, 1, { state: 'sown', seedlingId: seedling.id });
    g.nursery = { trays: [sownTray], seedlings: [seedling] };

    const round = deserializeGarden(serializeGarden(g));

    expect(round.nursery.trays.map((t) => t.label)).toEqual(['A']);
    // Seedling round-trips with its cell linkage intact.
    expect(round.nursery.seedlings).toHaveLength(1);
    expect(round.nursery.seedlings[0]).toMatchObject({
      id: seedling.id,
      cultivarId: 'tomato.brandywine',
      trayId: tray.id,
      row: 0,
      col: 1,
    });
    // The sown slot survives and still points at the seedling.
    expect(round.nursery.trays[0].slots[1]).toEqual({
      state: 'sown',
      seedlingId: seedling.id,
    });
  });
});

describe('files and the custom cultivars of the garden that is open', () => {
  afterEach(() => setCustomCultivars([]));
  const mine: Cultivar = {
    ...getCultivar('tomato.roma')!,
    id: 'tomato.mine',
    color: '#123456',
    footprintFt: 3,
  };

  it('writes a custom cultivar in full though the open garden knows it', () => {
    setCustomCultivars([mine]);
    const garden = { ...blankGarden(), collection: [mine] };
    expect(JSON.parse(serializeGarden(garden)).collection[0].color).toBe('#123456');
  });

  it("does not fill a file's collection from the open garden's", () => {
    setCustomCultivars([mine]);
    const file = { ...JSON.parse(serializeGarden(blankGarden())), collection: [{ id: mine.id }] };
    expect(deserializeGarden(JSON.stringify(file)).collection).toEqual([]);
  });

  // Such a plant always stayed where an old file put it, and opening one must not move it.
  it('leaves a custom plant of an old file in place, whatever garden is open', () => {
    const old = {
      ...blankGarden(),
      collection: [mine],
      structures: [struct({ id: 'bed', layout: { type: 'cell-grid', cellSizeFt: 1 / 6 } })],
      plantings: [plant({ id: 'p', parentId: 'bed', cultivarId: mine.id, x: 1.234, y: 5.678 })],
    };
    for (const open of [[], [mine]]) {
      setCustomCultivars(open);
      const [p] = deserializeGarden(JSON.stringify(old)).plantings;
      expect([p.x, p.y]).toEqual([1.234, 5.678]);
    }
  });
});

describe('plan entries and planting dates', () => {
  function planned(): Garden {
    const garden = createGarden({ name: 'g', widthFt: 10, lengthFt: 10 });
    garden.structures = [struct({ id: 's1' })];
    garden.plantings = [
      plant({
        id: 'p1',
        parentId: 's1',
        planEntryId: 'e1',
        plantedOn: '2027-05-04',
        outOn: '2027-09-30',
      }),
      plant({ id: 'p2', parentId: 's1', x: 2 }),
    ];
    garden.nursery.seedlings = [
      {
        ...createSeedling({ cultivarId: 'tomato' }),
        planEntryId: 'e2',
        hardeningSince: '2027-04-27',
      },
      createSeedling({ cultivarId: 'tomato' }),
    ];
    return garden;
  }

  /** The garden as each format holds it, with `fields` put on its first plant and seedling. */
  function saved(format: 'scene' | 'array', fields: Record<string, unknown>): string {
    const garden = planned();
    const data = JSON.parse(serializeGarden(garden));
    if (format === 'scene') {
      Object.assign(data.scene.nodes[1].data, fields);
    } else {
      delete data.scene;
      data.structures = garden.structures;
      data.zones = [];
      data.plantings = garden.plantings.map((p, i) => (i === 0 ? { ...p, ...fields } : p));
    }
    Object.assign(data.nursery.seedlings[0], fields);
    return JSON.stringify(data);
  }

  it('saves and loads plan entries and planting dates', () => {
    const json = serializeGarden(planned());
    const back = deserializeGarden(json);
    expect(back.plantings[0]).toMatchObject({
      planEntryId: 'e1',
      plantedOn: '2027-05-04',
      outOn: '2027-09-30',
    });
    expect(back.nursery.seedlings[0]).toMatchObject({
      planEntryId: 'e2',
      hardeningSince: '2027-04-27',
    });
    expect(back.plantings[1]).not.toHaveProperty('planEntryId');
    expect(back.plantings[1]).not.toHaveProperty('plantedOn');
    expect(back.nursery.seedlings[1]).not.toHaveProperty('planEntryId');
    expect(back.version).toBe(1);
  });

  it('loads them from the older array format', () => {
    const back = deserializeGarden(saved('array', {}));
    expect(back.plantings[0]).toMatchObject({
      planEntryId: 'e1',
      plantedOn: '2027-05-04',
      outOn: '2027-09-30',
    });
    expect(back.nursery.seedlings[0].planEntryId).toBe('e2');
  });

  describe.each(['scene', 'array'] as const)('in the %s format', (format) => {
    it.each([42, '', null, {}])('drops a plan entry of %j', (bad) => {
      const back = deserializeGarden(saved(format, { planEntryId: bad }));
      expect(back.plantings[0]).not.toHaveProperty('planEntryId');
      expect(back.nursery.seedlings[0]).not.toHaveProperty('planEntryId');
    });

    it.each(['2027-02-30', 'soon', 20270504, '', null])(
      'loads a planting date of %j as planned',
      (bad) => {
        const back = deserializeGarden(saved(format, { plantedOn: bad }));
        expect(back.plantings[0]).not.toHaveProperty('plantedOn');
      },
    );

    it.each(['2027-02-30', 'soon', 20270930, '', null, '2027-05-03'])(
      'drops a day out of the ground of %j',
      (bad) => {
        const back = deserializeGarden(saved(format, { outOn: bad }));
        expect(back.plantings[0]).not.toHaveProperty('outOn');
        expect(back.plantings[0].plantedOn).toBe('2027-05-04');
      },
    );

    it('keeps the day a plant was planted as its day out, and none without a planting', () => {
      const sameDay = deserializeGarden(saved(format, { outOn: '2027-05-04' }));
      expect(sameDay.plantings[0].outOn).toBe('2027-05-04');
      const planned = deserializeGarden(saved(format, { plantedOn: null }));
      expect(planned.plantings[0]).not.toHaveProperty('outOn');
    });

    it.each(['2027-02-30', 'soon', 20270427, '', null])(
      'loads a hardening date of %j as not hardening off',
      (bad) => {
        const back = deserializeGarden(saved(format, { hardeningSince: bad }));
        expect(back.nursery.seedlings[0]).not.toHaveProperty('hardeningSince');
      },
    );
  });
});
