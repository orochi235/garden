import { describe, expect, it } from 'vitest';
import { freePositions, layoutSlots, planOut, plantableParents } from './bedSpace';
import { computeOccupancy, resolveFootprint } from './cellOccupancy';
import { getAllCultivars, getCultivar } from './cultivars';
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
    const moves = planOut(garden, idsIn(garden), parent.id, null);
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
      const moves = planOut(garden, idsIn(garden), parent.id, null);
      expect(moves.filter((m) => m.replaces)).toHaveLength(2);
      for (let count = 1; count <= moves.length; count++) {
        const ids = moves.slice(0, count).map((m) => m.seedlingId);
        const alone = planOut(garden, ids, parent.id, null);
        expect(alone.map((m) => m.seedlingId)).toEqual(ids);
      }
    }
  });

  it('moves the crops that fit past one that does not', () => {
    const narrow = { ...bed(), width: 1.4 };
    const garden = gardenWith(narrow, [], ['zucchini', 'basil']);
    const [, basil] = idsIn(garden);
    expect(planOut(garden, idsIn(garden), narrow.id, null).map((m) => m.seedlingId)).toEqual([
      basil,
    ]);
  });

  it('leaves out a seedling that is in no tray', () => {
    const parent = bed();
    const garden = gardenWith(parent, [], ['basil', 'basil']);
    garden.nursery.seedlings[0].trayId = null;
    expect(planOut(garden, idsIn(garden), parent.id, null)).toHaveLength(1);
  });
});
