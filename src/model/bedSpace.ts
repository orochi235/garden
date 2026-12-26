import type { Plan } from '@eric/planner';
import { type CellRef, resolveFootprint, validCellsForContainer } from './cellOccupancy';
import { getSlots, type ParentBounds } from './layout';
import type { Seedling } from './nursery';
import { entryFor, type PlantRef } from './planLinks';
import { type Garden, getPlantableBounds, type Planting, type Structure, type Zone } from './types';

type Parent = Structure | Zone;
interface Point {
  x: number;
  y: number;
}

type Placed = Pick<Planting, 'parentId' | 'cultivarId' | 'x' | 'y'>;

interface Spaced extends Point {
  rSpacing: number;
}

/** The cells of a bed that has no layout. */
const CELL_SIZE_FT = 1 / 6;
/** What a plant of a cultivar the garden doesn't know takes, which is the size it is drawn. */
const UNKNOWN_SIZE = { rFootprint: 0.25, rSpacing: 0.25 };
/** Feet by which a crop may miss, as cells of a sixth of a foot don't add up exactly. */
const TOLERANCE_FT = 1e-6;

/** The beds, pots, planters, and zones that crops go in, in the order the garden holds them. */
export function plantableParents(garden: Garden): Parent[] {
  return [
    ...garden.structures.filter((s) => s.container),
    ...garden.zones.filter((z) => z.pattern !== 'crosshatch'),
  ];
}

/**
 * The places a layout gives a bed's plants, parent-local, each once. The first plant in the garden's
 * list gets the first, and so on. Null for a bed whose plants stay where they are put.
 */
export function layoutSlots(parent: Parent): Point[] | null {
  const { layout } = parent;
  if (!layout || layout.type === 'cell-grid') return null;
  const slots = getSlots(layout, getPlantableBounds(parent)).map(({ x, y }) => ({
    x: x - parent.x,
    y: y - parent.y,
  }));
  return [...new Map(slots.map((slot) => [`${slot.x},${slot.y}`, slot])).values()];
}

const sizeOf = (plant: Pick<Planting, 'cultivarId' | 'x' | 'y'>) => ({
  ...UNKNOWN_SIZE,
  ...resolveFootprint(plant),
});

function isInside({ x, y }: Point, radius: number, bounds: ParentBounds): boolean {
  const toLeft = x - bounds.x;
  const toTop = y - bounds.y;
  const room =
    bounds.shape === 'circle'
      ? Math.min(bounds.width, bounds.length) / 2 -
        Math.hypot(toLeft - bounds.width / 2, toTop - bounds.length / 2)
      : Math.min(toLeft, toTop, bounds.width - toLeft, bounds.length - toTop);
  return room >= radius - TOLERANCE_FT;
}

/**
 * Those of `spots` that are clear of `others` and of the ones taken before them, for a crop of this
 * spacing.
 */
function clearSpots(spots: Point[], others: Spaced[], rSpacing: number): Point[] {
  // Squares as wide as any two plants need between them, so only the nine around a spot matter.
  // Comparing every pair takes over a second in a 40 ft zone.
  const widest = others.reduce((most, p) => Math.max(most, p.rSpacing), rSpacing);
  const square = (feet: number) => Math.floor(feet / (rSpacing + widest));
  const squares = new Map<string, Spaced[]>();
  const add = (plant: Spaced) => {
    const key = `${square(plant.x)},${square(plant.y)}`;
    const plants = squares.get(key);
    if (plants) plants.push(plant);
    else squares.set(key, [plant]);
  };
  const isClear = ({ x, y }: Point) => {
    for (let col = square(x) - 1; col <= square(x) + 1; col++) {
      for (let row = square(y) - 1; row <= square(y) + 1; row++) {
        for (const p of squares.get(`${col},${row}`) ?? []) {
          const apart = Math.hypot(p.x - x, p.y - y);
          if (apart < p.rSpacing + rSpacing - TOLERANCE_FT) return false;
        }
      }
    }
    return true;
  };

  others.forEach(add);
  return spots.filter((spot) => {
    if (!isClear(spot)) return false;
    add({ ...spot, rSpacing });
    return true;
  });
}

/**
 * Up to `limit` free positions, parent-local, left to right and then top to bottom. A layout with
 * slots gives those left once each plant already there has one, in the layout's own order.
 */
export function freePositions(
  parent: Parent,
  existing: Placed[],
  cultivarId: string,
  limit: number,
): Point[] {
  const here = existing.filter((p) => p.parentId === parent.id);
  const slots = layoutSlots(parent);
  if (slots) return slots.slice(here.length).slice(0, limit);

  const others = here.map((p) => ({ x: p.x, y: p.y, rSpacing: sizeOf(p).rSpacing }));
  const { rFootprint, rSpacing } = sizeOf({ cultivarId, x: 0, y: 0 });
  const bounds = getPlantableBounds(parent);
  const cellSizeFt = parent.layout?.type === 'cell-grid' ? parent.layout.cellSizeFt : CELL_SIZE_FT;
  const cells = validCellsForContainer(bounds, cellSizeFt).filter((cell) =>
    isInside(cell, rFootprint, bounds),
  );
  const fill = (inTurn: CellRef[]) =>
    clearSpots(
      inTurn.map(({ x, y }) => ({ x: x - parent.x, y: y - parent.y })),
      others,
      rSpacing,
    ).sort((a, b) => a.y - b.y || a.x - b.x);

  // Straight rows, and then whatever gaps the plants already there leave between them.
  const pitch = Math.max(1, Math.ceil((2 * rSpacing - TOLERANCE_FT) / cellSizeFt));
  const firstCol = cells.reduce((least, cell) => Math.min(least, cell.col), Infinity);
  const firstRow = cells[0]?.row;
  const isInRows = ({ col, row }: CellRef) =>
    (col - firstCol) % pitch === 0 && (row - firstRow) % pitch === 0;
  const rows = fill([...cells.filter(isInRows), ...cells]);
  if (rows.length >= limit) return rows.slice(0, limit);
  // Rows a whole number of cells apart can hold fewer than plants staggered from row to row.
  const staggered = fill(cells);
  return (staggered.length > rows.length ? staggered : rows).slice(0, limit);
}

/** The seedlings with these ids that are in a tray, by tray as the garden holds them, then by cell. */
function inTrayOrder({ trays, seedlings }: Garden['nursery'], ids: string[]): Seedling[] {
  const wanted = new Set(ids);
  const place = new Map(trays.map((tray, i) => [tray.id, i]));
  const rank = ({ trayId, row, col }: Seedling) => [
    place.get(trayId ?? '') ?? 0,
    row ?? 0,
    col ?? 0,
  ];
  return seedlings
    .filter((s) => wanted.has(s.id) && s.trayId !== null && place.has(s.trayId))
    .sort((a, b) => {
      const [ofA, ofB] = [rank(a), rank(b)];
      return ofA[0] - ofB[0] || ofA[1] - ofB[1] || ofA[2] - ofB[2];
    });
}

/**
 * Which of these seedlings fit in a bed, and where. They take the places of planned plants of the
 * same sowing first, and then free positions, one crop at a time. Asked again for only the first so
 * many of the result, it finds a place for each.
 */
export function planOut(
  garden: Garden,
  seedlingIds: string[],
  parentId: string,
  plan: Plan | null,
): { seedlingId: string; replaces?: string; at?: Point }[] {
  const parent = plantableParents(garden).find((p) => p.id === parentId);
  if (!parent) return [];
  const sowing = (plant: Pick<PlantRef, 'cultivarId' | 'stage' | 'planEntryId'>) =>
    JSON.stringify([plant.cultivarId, plan && entryFor(plant, plan)?.id]);

  const planned = new Map<string, string[]>();
  for (const p of garden.plantings) {
    if (p.parentId !== parentId || p.plantedOn) continue;
    const key = sowing({ ...p, stage: 'planned' });
    planned.set(key, [...(planned.get(key) ?? []), p.id]);
  }

  const replacing: { seedlingId: string; replaces: string }[] = [];
  const others = new Map<string, string[]>();
  for (const s of inTrayOrder(garden.nursery, seedlingIds)) {
    const replaces = planned.get(sowing({ ...s, stage: 'seedling' }))?.shift();
    if (replaces) replacing.push({ seedlingId: s.id, replaces });
    else others.set(s.cultivarId, [...(others.get(s.cultivarId) ?? []), s.id]);
  }

  const there: Placed[] = [...garden.plantings];
  const added = [...others].flatMap(([cultivarId, ids]) => {
    const spots = freePositions(parent, there, cultivarId, ids.length);
    there.push(...spots.map((at) => ({ parentId, cultivarId, ...at })));
    return spots.map((at, i) => ({ seedlingId: ids[i], at }));
  });
  return [...replacing, ...added];
}
