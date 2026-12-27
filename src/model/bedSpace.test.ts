import { EMPTY_CLIMATE, type Plan, type PlanEntry } from '@eric/planner';
import { describe, expect, it } from 'vitest';
import { withKnownEndings } from '../testing/knownEndings';
import {
  assignSlots,
  freePositions,
  layoutSlots,
  pairsInOnePlace,
  placeNear,
  planOut,
  plantableAt,
  plantableParents,
} from './bedSpace';
import { computeOccupancy, resolveFootprint } from './cellOccupancy';
import { getAllCultivars, getCultivar } from './cultivars';
import { ALWAYS, type GroundTime } from './groundTime';
import type { Layout } from './layout';
import { createSeedling, createTray } from './nursery';
import {
  createGarden,
  createPlanting,
  createStructure,
  createZone,
  getPlantableBounds,
  type Planting,
  type Structure,
  type Zone,
} from './types';

type Point = { x: number; y: number };

const TODAY = '2027-06-01';

/** 4 ft × 4 ft outside its walls. */
const bed = (layout?: Layout | null): Structure => {
  const made = createStructure({ type: 'raised-bed', x: 10, y: 20, width: 4, length: 4 });
  return layout === undefined ? made : { ...made, layout };
};
/** Feet across and down, outside the walls. */
const SIZES = [
  [4, 8],
  [3, 6],
  [4, 4],
];
const sized = (width: number, length: number): Structure => ({ ...bed(), width, length });
const pot = () => createStructure({ type: 'pot', x: 3, y: 3, width: 2, length: 2 });
const plant = (parent: Structure | Zone, cultivarId: string, at: Point): Planting =>
  createPlanting({ parentId: parent.id, cultivarId, ...at });
const all = (parent: Structure | Zone, cultivarId: string, existing: Planting[] = []) =>
  freePositions(parent, existing, cultivarId, Number.POSITIVE_INFINITY);

const between = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** The least distance between two of these. */
const closest = (points: Point[]) =>
  Math.min(...points.flatMap((a, i) => points.slice(i + 1).map((b) => between(a, b))));
const inReadingOrder = (points: Point[]) =>
  points.every((p, i) => {
    const last = points[i - 1];
    return !last || p.y > last.y || (p.y === last.y && p.x > last.x);
  });

it('rests on the sizes these tests assume', () => {
  expect(getCultivar('tomato')).toMatchObject({ footprintFt: 1, spacingFt: 2 });
  expect(getCultivar('basil')).toMatchObject({ footprintFt: 0.75, spacingFt: 0.5 });
  expect(getCultivar('zucchini')).toMatchObject({ footprintFt: 1.5, spacingFt: 3 });
});

describe('a bed with cells, or with no layout', () => {
  it('fills in reading order at the crop spacing', () => {
    for (const parent of [bed(), bed(null)]) {
      const spots = all(parent, 'tomato');
      expect(spots).toHaveLength(4);
      expect(closest(spots)).toBeGreaterThan(2 - 1e-6);
      expect(inReadingOrder(spots)).toBe(true);
    }
  });

  it('plants in straight rows for as long as they hold what is asked for, and then fills the bed', () => {
    const parent = sized(4, 8);
    const lines = (spots: Point[]) => new Set(spots.map((p) => p.x)).size;
    // Bell peppers need a foot and a half: two to a row in straight rows, and more when staggered.
    const rows = freePositions(parent, [], 'pepper-sweet.bell', 10);
    expect(rows).toHaveLength(10);
    expect(lines(rows)).toBe(2);

    const full = freePositions(parent, [], 'pepper-sweet.bell', 13);
    expect(full).toHaveLength(13);
    expect(lines(full)).toBeGreaterThan(2);
    expect(all(parent, 'pepper-sweet.bell')).toEqual(full);
  });

  it('places every number up to the most it says fit, clear of each other', () => {
    for (const [width, length] of SIZES) {
      const parent = sized(width, length);
      for (const cultivarId of ['pepper-sweet.bell', 'tomato', 'basil', 'lettuce', 'broccoli']) {
        for (const there of [[], [plant(parent, 'basil', { x: 0.8, y: 0.8 })]]) {
          const most = all(parent, cultivarId, there).length;
          for (let count = 1; count <= most + 1; count++) {
            const spots = freePositions(parent, there, cultivarId, count);
            expect(spots).toHaveLength(Math.min(count, most));
            const { spacingFt = 0, footprintFt = 0 } = getCultivar(cultivarId) ?? {};
            expect(closest(spots)).toBeGreaterThan(Math.max(spacingFt, footprintFt) - 1e-6);
          }
        }
      }
    }
  });

  it('fills the gaps of a bed that is not in rows', () => {
    const parent = bed();

    // Beside this one, off the rows.
    const there = [plant(parent, 'basil', { x: 0.8, y: 0.8 })];
    const spots = all(parent, 'basil', there);
    expect(inReadingOrder(spots)).toBe(true);
    const full = [...there, ...spots.map((at) => plant(parent, 'basil', at))];
    expect(closest(full)).toBeGreaterThan(0.75 - 1e-6);
    expect(all(parent, 'basil', full)).toEqual([]);
  });

  it('goes on with the same rows a few at a time', () => {
    const parent = bed();
    const few = freePositions(parent, [], 'basil', 6);
    const there = few.map((at) => plant(parent, 'basil', at));
    const more = freePositions(parent, there, 'basil', 10);
    expect([...few, ...more]).toEqual(freePositions(parent, [], 'basil', 16));
  });

  it.each(getAllCultivars().map((c) => c.id))(
    'gives %s places the canvas marks no conflict in',
    (cultivarId) => {
      // Where a bed is decides how its cells round.
      for (const [i, [width, length]] of SIZES.entries()) {
        const parent = { ...sized(width, length), x: [0, 7, 13.5][i] };
        const { footprintConflict, spacingConflict } = computeOccupancy({
          bounds: getPlantableBounds(parent),
          cellSizeFt: 1 / 6,
          plantings: all(parent, cultivarId).flatMap(
            (at) => resolveFootprint({ cultivarId, ...at }, parent.x, parent.y) ?? [],
          ),
        });
        expect([footprintConflict.size, spacingConflict.size]).toEqual([0, 0]);
      }
    },
  );

  it('gives as many as asked for, from the first on', () => {
    const parent = bed();
    expect(freePositions(parent, [], 'tomato', 3)).toEqual(all(parent, 'tomato').slice(0, 3));
    expect(freePositions(parent, [], 'tomato', 0)).toEqual([]);
  });

  it('keeps clear of what is there by both spacings', () => {
    const parent = bed();
    const middle = { x: 2, y: 2 };
    const spots = all(parent, 'basil', [plant(parent, 'tomato', middle)]);
    expect(spots.length).toBeGreaterThan(0);
    // A footprint wider than the crop's spacing is what counts: 1 ft for tomato, 0.375 for basil.
    for (const spot of spots) expect(between(spot, middle)).toBeGreaterThan(1.375 - 1e-6);
    expect(closest(spots)).toBeGreaterThan(0.75 - 1e-6);
  });

  it('ignores what is in other beds', () => {
    const [parent, other] = [bed(), bed()];
    const there = [plant(other, 'tomato', { x: 2, y: 2 })];
    expect(all(parent, 'tomato', there)).toHaveLength(4);
  });

  it('gives a plant of an unknown cultivar the half foot it is drawn at', () => {
    const parent = bed();
    const middle = { x: 2, y: 2 };
    const spots = all(parent, 'basil', [plant(parent, 'no-such-plant', middle)]);
    const nearest = Math.min(...spots.map((spot) => between(spot, middle)));
    expect(nearest).toBeGreaterThan(0.625 - 1e-6);
    expect(nearest).toBeLessThan(0.9);
    expect(all(parent, 'no-such-plant').length).toBeGreaterThan(0);
  });

  it('keeps the footprint inside the walls, and inside a round pot', () => {
    const wall = 1 / 12;
    for (const { x, y } of all(bed(), 'basil')) {
      for (const at of [x, y]) {
        expect(at).toBeGreaterThan(wall + 0.375 - 1e-6);
        expect(at).toBeLessThan(4 - wall - 0.375 + 1e-6);
      }
    }
    const round: Structure = { ...pot(), width: 4, length: 4, layout: null };
    const spots = all(round, 'basil');
    expect(spots.length).toBeGreaterThan(4);
    for (const spot of spots) {
      expect(between(spot, { x: 2, y: 2 })).toBeLessThan(2 - round.wallThicknessFt - 0.375 + 1e-6);
    }
  });

  it('gives nothing for a crop wider than the bed', () => {
    expect(all({ ...bed(), width: 1.4 }, 'zucchini')).toEqual([]);
    expect(all({ ...bed(), length: 1.4 }, 'zucchini')).toEqual([]);
  });

  it('gives nothing for a bed with no inside, or cells of no size', () => {
    expect(all({ ...bed(), width: 0.1 }, 'tomato')).toEqual([]);
    expect(all(bed({ type: 'cell-grid', cellSizeFt: 0 }), 'tomato')).toEqual([]);
  });
});

describe('a bed with slots', () => {
  it('offers the one slot of a pot, and none once it is taken', () => {
    const parent = pot();
    expect(all(parent, 'tomato')).toEqual([{ x: 1, y: 1 }]);
    expect(all(parent, 'tomato', [plant(parent, 'basil', { x: 1, y: 1 })])).toEqual([]);
  });

  it('offers the slots a grid has left, in reading order', () => {
    const parent = bed({ type: 'grid', cellSizeFt: 1 });
    const slots = all(parent, 'tomato');
    expect(slots).toHaveLength(9);
    expect(inReadingOrder(slots)).toBe(true);
    // The store moves a plant to the slot for its place in the bed, so wherever it is it takes one.
    const there = [plant(parent, 'basil', { x: 3.1, y: 3.1 })];
    expect(all(parent, 'tomato', there)).toEqual(slots.slice(1));
  });

  it('offers each snap point once', () => {
    const points = [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 1, y: 1 },
    ];
    const parent = bed({ type: 'snap-points', points });
    expect(all(parent, 'tomato')).toHaveLength(2);
    expect(layoutSlots(bed({ type: 'snap-points', points: [] }))).toEqual([]);
  });
});

describe('one plant put somewhere by hand', () => {
  const home = bed();
  const round = pot();
  const put = (parent: Structure, cultivarId: string, at: Point, existing: Planting[] = []) =>
    placeNear(parent, existing, cultivarId, at);

  it('goes back where it was in a bed filled to the most it holds', () => {
    const spots = all(home, 'basil');
    const full = spots.map((at) => plant(home, 'basil', at));
    for (const [i, spot] of spots.entries()) {
      const others = full.filter((_, j) => j !== i);
      expect(between(put(home, 'basil', spot, others), spot)).toBeLessThan(1e-6);
    }
  });

  it('may be closer than its spacing, but not in the way of another', () => {
    const there = [plant(home, 'tomato', { x: 2, y: 2 })];
    const beside = { x: 3.1, y: 2 };
    expect(between(put(home, 'tomato', beside, there), beside)).toBeLessThan(0.15);
    const moved = put(home, 'tomato', { x: 2.2, y: 2 }, there);
    expect(between(moved, { x: 2, y: 2 })).toBeGreaterThan(1 - 1e-6);
    expect(between(moved, { x: 2.2, y: 2 })).toBeLessThan(1);
  });

  it('stays inside the walls', () => {
    const { x, y } = put(home, 'tomato', { x: 0, y: 4 });
    expect(x).toBeGreaterThan(1 / 12 + 0.5 - 1e-6);
    expect(y).toBeLessThan(4 - 1 / 12 - 0.5 + 1e-6);
  });

  it('goes to the nearest cell where there is no room for it', () => {
    const at = { x: 1, y: 1 };
    const narrow = { ...home, width: 1.4 };
    expect(between(put(narrow, 'zucchini', at), at)).toBeLessThan(0.15);
    const full = all(home, 'basil').map((spot) => plant(home, 'basil', spot));
    expect(between(put(home, 'tomato', at, full), at)).toBeLessThan(0.15);
    expect(put({ ...home, width: 0.1 }, 'tomato', at)).toEqual(at);
  });

  it('stays just where it is put in a bed with no layout, if it can', () => {
    const free = bed(null);
    const at = { x: 1.01, y: 1.02 };
    expect(put(free, 'tomato', at)).toEqual(at);
    expect(between(put(free, 'tomato', at, [plant(free, 'tomato', at)]), at)).toBeGreaterThan(0.9);
  });

  it('takes the first slot left in a bed that has them, and stays put when none is', () => {
    const middle = { x: 1, y: 1 };
    const at = { x: 0.2, y: 0.3 };
    expect(put(round, 'basil', at)).toEqual(middle);
    expect(put(round, 'basil', at, [plant(round, 'basil', middle)])).toEqual(at);
  });
});

it('finds the bed or zone at a point, on a patio or not, and no exclusion zone', () => {
  const garden = createGarden({ name: 'Test', widthFt: 50, lengthFt: 50 });
  const patio = createStructure({ type: 'patio', x: 0, y: 0, width: 40, length: 40 });
  const zone = createZone({ x: 30, y: 0, width: 5, length: 5 });
  const keepOut = createZone({ x: 0, y: 0, width: 5, length: 5, pattern: 'crosshatch' });
  garden.structures = [patio, bed()];
  garden.zones = [keepOut, zone];
  const at = (x: number, y: number) => plantableAt(garden, { x, y })?.id;
  expect(at(12, 22)).toBe(garden.structures[1].id);
  expect(at(32, 2)).toBe(zone.id);
  expect(at(2, 2)).toBeUndefined();
  expect(at(20, 5)).toBeUndefined();
});

describe('crops that follow each other', () => {
  const time = (from: string, to: string | null): GroundTime => ({ from, to, estimated: false });
  const PEAS = time('2027-03-23', '2027-06-08');
  const AFTER = time('2027-06-08', '2027-10-14');
  const DURING = time('2027-05-04', '2027-10-14');
  /** What is free for a tomato in the ground at this time, where peas are. */
  const freeFor = (own: GroundTime, parent: Structure, peas: Planting[]) =>
    freePositions(parent, peas, 'tomato', Number.POSITIVE_INFINITY, {
      of: new Map(peas.map((p) => [p.id, PEAS])),
      own,
    });

  it('leaves a bed full of peas free for what goes in the day they come out', () => {
    for (const parent of [bed(), bed(null), pot(), bed({ type: 'grid', cellSizeFt: 1 })]) {
      const peas = all(parent, 'peas').map((at) => plant(parent, 'peas', at));
      expect(peas.length).toBeGreaterThan(0);
      expect(freeFor(AFTER, parent, peas)).toEqual(all(parent, 'tomato'));
      expect(freeFor(DURING, parent, peas)).toEqual([]);
      expect(freeFor(ALWAYS, parent, peas)).toEqual([]);
    }
  });

  it('shares slots between them', () => {
    const slots = [1, 2, 3].map((x) => ({ x, y: x }));
    const parent = bed({ type: 'snap-points', points: slots });
    const times = [PEAS, PEAS, AFTER, DURING, AFTER];
    const plants = times.map(() => plant(parent, 'peas', { x: 9, y: 9 }));
    const xs = (of: GroundTime[]) =>
      assignSlots(plants, slots, new Map(plants.map((p, i) => [p.id, of[i]]))).map((p) => p.x);
    expect(xs(times)).toEqual([1, 2, 1, 3, 2]);
    // One that finds none stays where it is.
    expect(xs([PEAS, PEAS, DURING, DURING, AFTER])).toEqual([1, 2, 3, 9, 1]);
    // With no two at different times, the first plant has the first slot, and so on.
    expect(xs(plants.map(() => ALWAYS))).toEqual([1, 2, 3, 9, 9]);
  });
});

it('finds the plants of one bed whose footprints overlap', () => {
  const [parent, other] = [bed(), bed()];
  const at = (x: number, cultivarId = 'tomato', where = parent) =>
    plant(where, cultivarId, { x, y: 1 });
  // A foot across each: these overlap, touch, and are in another bed.
  const [a, b, c, d] = [at(1), at(1.9), at(2.9), at(1, 'tomato', other)];
  expect(pairsInOnePlace([a, b, c, d])).toEqual([[a, b]]);
  // In the order given, and across squares of very different sizes.
  const [wide, small] = [at(1, 'zucchini'), at(2, 'basil')];
  expect(pairsInOnePlace([small, wide])).toEqual([[small, wide]]);
});

it('leaves out paths, fences, and exclusion zones', () => {
  const [path, fence, patio, trellis] = ['path', 'fence', 'patio', 'trellis'].map((type) =>
    createStructure({ type, x: 0, y: 0, width: 2, length: 2 }),
  );
  const [raised, round] = [bed(), pot()];
  const zone = createZone({ x: 0, y: 0, width: 4, length: 4 });
  const exclusion = createZone({ x: 0, y: 0, width: 4, length: 4, pattern: 'crosshatch' });
  const garden = {
    ...createGarden({ name: 'G', widthFt: 20, lengthFt: 20 }),
    structures: [path, raised, fence, patio, round, trellis],
    zones: [exclusion, zone],
  };
  expect(plantableParents(garden)).toEqual([raised, round, zone]);
});

describe('planOut', () => {
  /** A garden with this bed, what is in it, and a tray of seedlings of these cultivars. */
  function gardenWith(parent: Structure, there: Planting[], cultivarIds: string[]) {
    const tray = createTray({ rows: 1, cols: 72, cellSize: 'small', label: 'Tray 1' });
    return {
      ...createGarden({ name: 'G', widthFt: 40, lengthFt: 40 }),
      structures: [parent],
      plantings: there,
      nursery: {
        trays: [tray],
        seedlings: cultivarIds.map((cultivarId, col) =>
          createSeedling({ cultivarId, trayId: tray.id, row: 0, col }),
        ),
      },
    };
  }
  const idsIn = (garden: ReturnType<typeof gardenWith>) =>
    garden.nursery.seedlings.map((s) => s.id);
  /** More of three crops than a bed holds, by turns. */
  const MIXED = Array.from(
    { length: 48 },
    (_, i) => ['pepper-sweet.bell', 'basil', 'tomato'][i % 3],
  );

  it('gives no two seedlings one place, whatever they are', () => {
    const parent = sized(4, 8);
    const garden = gardenWith(parent, [], MIXED);
    const moves = planOut(garden, idsIn(garden), parent.id, null, TODAY);
    expect(moves.length).toBeGreaterThan(10);
    const crops = new Map(garden.nursery.seedlings.map((s) => [s.id, s.cultivarId]));
    const { footprintConflict, spacingConflict } = computeOccupancy({
      bounds: getPlantableBounds(parent),
      cellSizeFt: 1 / 6,
      plantings: moves.flatMap(
        ({ seedlingId, at = { x: 0, y: 0 } }) =>
          resolveFootprint({ cultivarId: crops.get(seedlingId)!, ...at }, parent.x, parent.y) ?? [],
      ),
    });
    expect([footprintConflict.size, spacingConflict.size]).toEqual([0, 0]);
  });

  it('finds room for the first so many when asked for just those', () => {
    const there = (parent: Structure) => [
      plant(parent, 'tomato', { x: 1, y: 1 }),
      plant(parent, 'basil', { x: 2.7, y: 1.1 }),
    ];
    for (const parent of [sized(4, 8), sized(3, 6), bed({ type: 'grid', cellSizeFt: 1 })]) {
      const garden = gardenWith(parent, there(parent), MIXED);
      const moves = planOut(garden, idsIn(garden), parent.id, null, TODAY);
      expect(moves.filter((m) => m.replaces)).toHaveLength(2);
      for (let count = 1; count <= moves.length; count++) {
        const ids = moves.slice(0, count).map((m) => m.seedlingId);
        const alone = planOut(garden, ids, parent.id, null, TODAY);
        expect(alone.map((m) => m.seedlingId)).toEqual(ids);
      }
    }
  });

  it('moves the crops that fit past one that does not', () => {
    const narrow = { ...bed(), width: 1.4 };
    const garden = gardenWith(narrow, [], ['zucchini', 'basil']);
    const [, basil] = idsIn(garden);
    expect(planOut(garden, idsIn(garden), narrow.id, null, TODAY).map((m) => m.seedlingId)).toEqual(
      [basil],
    );
  });

  it('leaves out a seedling that is in no tray', () => {
    const parent = bed();
    const garden = gardenWith(parent, [], ['basil', 'basil']);
    garden.nursery.seedlings[0].trayId = null;
    expect(planOut(garden, idsIn(garden), parent.id, null, TODAY)).toHaveLength(1);
  });

  describe('where another crop still stands', () => {
    withKnownEndings();
    const sowing = (cropId: string, outdoorDate?: string): PlanEntry => ({
      id: cropId,
      cultivarId: cropId,
      cropId,
      outdoorDate,
    });
    const planWith = (...entries: PlanEntry[]): Plan => ({
      id: 'p',
      version: 1,
      name: '2027 plan',
      year: 2027,
      orderLeadWeeks: 3,
      climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14', zone: '6b' },
      entries,
    });
    // Peas until Jun 8, and tomatoes after them.
    const PLAN = planWith(sowing('peas'), sowing('tomato', '2027-06-10'));
    const peasIn = (parent: Structure, at: Point): Planting => ({
      ...plant(parent, 'peas', at),
      plantedOn: '2027-03-23',
    });
    const [here, there] = [
      { x: 1, y: 1 },
      { x: 3, y: 3 },
    ];

    it('takes a free place, and still uses up the planned plant', () => {
      const parent = bed();
      const planned = plant(parent, 'tomato', here);
      const garden = gardenWith(parent, [peasIn(parent, here), planned], ['tomato']);
      const [seedlingId] = idsIn(garden);
      const [move, ...rest] = planOut(garden, [seedlingId], parent.id, PLAN, TODAY);
      expect(rest).toEqual([]);
      expect(move).toMatchObject({ seedlingId, replaces: planned.id });
      expect(between(move.at!, here)).toBeGreaterThan(1);
      // Once the peas are out, the place is its own.
      expect(planOut(garden, [seedlingId], parent.id, PLAN, '2027-06-08')).toEqual([
        { seedlingId, replaces: planned.id },
      ]);
    });

    it('leaves plants of one sowing as close together as they were planned', () => {
      const parent = { ...bed(), width: 2, length: 2 };
      const planned = [0.8, 1.2].map((x) => plant(parent, 'tomato', { x, y: 1 }));
      const garden = gardenWith(parent, planned, ['tomato', 'tomato']);
      for (const plan of [PLAN, null]) {
        expect(planOut(garden, idsIn(garden), parent.id, plan, TODAY)).toEqual(
          idsIn(garden).map((seedlingId, i) => ({ seedlingId, replaces: planned[i].id })),
        );
      }
    });

    it('takes a clear place of the sowing before one that is not', () => {
      const parent = bed();
      const planned = [here, there].map((at) => plant(parent, 'tomato', at));
      const garden = gardenWith(parent, [peasIn(parent, here), ...planned], ['tomato']);
      const [seedlingId] = idsIn(garden);
      expect(planOut(garden, [seedlingId], parent.id, PLAN, TODAY)).toEqual([
        { seedlingId, replaces: planned[1].id },
      ]);
    });

    it('does not fit where nothing else is free', () => {
      const parent = pot();
      const middle = { x: 1, y: 1 };
      const plants = [peasIn(parent, middle), plant(parent, 'tomato', middle)];
      const garden = gardenWith(parent, plants, ['tomato']);
      expect(planOut(garden, idsIn(garden), parent.id, PLAN, TODAY)).toEqual([]);
    });

    it('stays with a place that was planned to overlap another plan', () => {
      const parent = bed();
      const planned = [plant(parent, 'peas', here), plant(parent, 'tomato', here)];
      const garden = gardenWith(parent, planned, ['tomato']);
      const early = planWith(sowing('peas'), sowing('tomato', '2027-05-04'));
      const move = planOut(garden, idsIn(garden), parent.id, early, TODAY)[0];
      expect(move).toEqual({ seedlingId: idsIn(garden)[0], replaces: planned[1].id });
    });

    it('finds room for the first so many when asked for just those', () => {
      const parent = sized(4, 8);
      const places = all(parent, 'tomato').slice(0, 5);
      const plants = [
        ...places.slice(0, 3).map((at) => peasIn(parent, at)),
        ...places.map((at) => plant(parent, 'tomato', at)),
      ];
      const garden = gardenWith(parent, plants, [...Array(12).fill('tomato'), 'basil', 'basil']);
      const moves = planOut(garden, idsIn(garden), parent.id, PLAN, TODAY);
      expect(moves.filter((m) => m.replaces && !m.at)).toHaveLength(2);
      expect(moves.some((m) => m.replaces && m.at)).toBe(true);
      for (let count = 1; count <= moves.length; count++) {
        const ids = moves.slice(0, count).map((m) => m.seedlingId);
        const alone = planOut(garden, ids, parent.id, PLAN, TODAY);
        expect(alone.map((m) => m.seedlingId)).toEqual(ids);
      }
    });
  });
});
