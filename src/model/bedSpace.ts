import type { Plan } from '@eric/planner';
import { type CellRef, resolveFootprint, validCellsForContainer } from './cellOccupancy';
import { ALWAYS, type GroundTime, groundTimes, outDateFor, overlaps, timeFor } from './groundTime';
import { getSlots, type ParentBounds } from './layout';
import type { Seedling } from './nursery';
import { entryFor, type PlantRef } from './planLinks';
import { type Garden, getPlantableBounds, type Planting, type Structure, type Zone } from './types';

type Parent = Structure | Zone;
interface Point {
  x: number;
  y: number;
}

type Placed = Pick<Planting, 'parentId' | 'cultivarId' | 'x' | 'y'> & { id?: string };

interface Spaced extends Point {
  rSpacing: number;
}

/** When the plants in a bed are in the ground, by id, and when the one to place will be. */
interface Timing {
  of: Map<string, GroundTime>;
  own: GroundTime;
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

/**
 * A bed's plants in its slots: in turn, each takes the first slot that none before it holds while it is
 * in the ground. One that finds none stays where it is.
 */
export function assignSlots<P extends Point & { id?: string }>(
  plantings: P[],
  slots: Point[],
  times: Map<string, GroundTime>,
): P[] {
  const inSlot: GroundTime[][] = slots.map(() => []);
  // Slots only fill up, so plants alike in time go on from where the last of them got one.
  const nextFor = new Map<GroundTime, number>();
  return plantings.map((p) => {
    const time = times.get(p.id ?? '') ?? ALWAYS;
    let at = nextFor.get(time) ?? 0;
    while (at < slots.length && inSlot[at].some((other) => overlaps(other, time))) at++;
    nextFor.set(time, at);
    if (at === slots.length) return p;
    inSlot[at].push(time);
    return { ...p, ...slots[at] };
  });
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

/** Things to find by where they are, in squares of this many feet: `near` looks in the nine around a point. */
function inSquares<T extends Point>(feet: number) {
  const square = (at: number) => Math.floor(at / feet);
  const squares = new Map<string, T[]>();
  return {
    add(thing: T) {
      const key = `${square(thing.x)},${square(thing.y)}`;
      const things = squares.get(key);
      if (things) things.push(thing);
      else squares.set(key, [thing]);
    },
    near({ x, y }: Point): T[] {
      const found: T[] = [];
      for (let col = square(x) - 1; col <= square(x) + 1; col++) {
        for (let row = square(y) - 1; row <= square(y) + 1; row++) {
          found.push(...(squares.get(`${col},${row}`) ?? []));
        }
      }
      return found;
    },
  };
}

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const footprintsOverlap = (a: Placed, b: Placed) =>
  apart(a, b) < sizeOf(a).rFootprint + sizeOf(b).rFootprint - TOLERANCE_FT;

/** Every two plants in one bed whose footprints overlap, whatever their times, in the order given. */
export function pairsInOnePlace<P extends Placed>(plantings: P[]): [P, P][] {
  const beds = new Map<string, P[]>();
  for (const p of plantings) {
    const plants = beds.get(p.parentId);
    if (plants) plants.push(p);
    else beds.set(p.parentId, [p]);
  }
  return [...beds.values()].flatMap((plants) => {
    const widest = plants.reduce((most, p) => Math.max(most, sizeOf(p).rFootprint), 0);
    const before = inSquares<P>(2 * widest);
    return plants.flatMap((p) => {
      const pairs = before.near(p).filter((other) => footprintsOverlap(other, p));
      before.add(p);
      return pairs.map((other): [P, P] => [other, p]);
    });
  });
}

/**
 * Those of `spots` that are clear of `others` and of the ones taken before them, for a crop of this
 * spacing.
 */
function clearSpots(spots: Point[], others: Spaced[], rSpacing: number): Point[] {
  // Squares as wide as any two plants need between them, so only the nine around a spot matter.
  // Comparing every pair takes over a second in a 40 ft zone.
  const widest = others.reduce((most, p) => Math.max(most, p.rSpacing), rSpacing);
  const { add, near } = inSquares<Spaced>(rSpacing + widest);
  const isClear = (spot: Point) =>
    near(spot).every((p) => apart(p, spot) >= p.rSpacing + rSpacing - TOLERANCE_FT);

  others.forEach(add);
  return spots.filter((spot) => {
    if (!isClear(spot)) return false;
    add({ ...spot, rSpacing });
    return true;
  });
}

/**
 * Up to `limit` free positions, parent-local, left to right and then top to bottom. A layout with
 * slots gives those left once each plant already there has one, in the layout's own order. With
 * `time`, only plants that are ever in the ground together keep clear of each other.
 */
export function freePositions(
  parent: Parent,
  existing: Placed[],
  cultivarId: string,
  limit: number,
  time: Timing = { of: new Map(), own: ALWAYS },
): Point[] {
  const here = existing.filter((p) => p.parentId === parent.id);
  const isThen = (p: Placed) => overlaps(time.of.get(p.id ?? '') ?? ALWAYS, time.own);
  const slots = layoutSlots(parent);
  if (slots) {
    // The store gives a plant the slot for its place in the bed, so one put elsewhere moves there.
    const unplaced = here.map((p) => ({ ...p, x: Number.NaN, y: Number.NaN }));
    const keyOf = ({ x, y }: Point) => `${x},${y}`;
    const taken = new Set(assignSlots(unplaced, slots, time.of).filter(isThen).map(keyOf));
    return slots.filter((slot) => !taken.has(keyOf(slot))).slice(0, limit);
  }

  const others = here.filter(isThen).map((p) => ({ x: p.x, y: p.y, rSpacing: sizeOf(p).rSpacing }));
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

/** What a seedling is in the garden, planted out today. */
export function asPlantedOut(
  { cultivarId, planEntryId: link }: Pick<Seedling, 'cultivarId' | 'planEntryId'>,
  plan: Plan | null,
  today: string,
): Pick<Planting, 'cultivarId' | 'planEntryId' | 'plantedOn' | 'outOn'> {
  // With no link, a planting can belong to another sowing than a seedling does.
  const planEntryId =
    link ?? (plan ? entryFor({ cultivarId, stage: 'seedling' }, plan)?.id : undefined);
  const outOn = outDateFor({ cultivarId, planEntryId }, plan, today);
  return { cultivarId, planEntryId, plantedOn: today, outOn };
}

/** A seedling's move into a bed. With `replaces`, it uses up that planned plant, and with no `at`, takes its place. */
interface Move {
  seedlingId: string;
  replaces?: string;
  at?: Point;
}

/**
 * Which of these seedlings fit in a bed, and where. They take the places of planned plants of the
 * same sowing first, and then free positions, one crop at a time. Where another crop still holds a
 * planned plant's place, the seedling takes a free one instead. Asked again for only the first so
 * many of the result, it finds a place for each.
 */
export function planOut(
  garden: Garden,
  seedlingIds: string[],
  parentId: string,
  plan: Plan | null,
  today: string,
): Move[] {
  const parent = plantableParents(garden).find((p) => p.id === parentId);
  if (!parent) return [];
  const sowing = (plant: Pick<PlantRef, 'cultivarId' | 'stage' | 'planEntryId'>) =>
    JSON.stringify([plant.cultivarId, plan && entryFor(plant, plan)?.id]);

  const { collection } = garden;
  const plantings = garden.plantings.filter((p) => p.parentId === parentId);
  const times = groundTimes({ plantings, collection }, plan, today);
  const planned = new Map<string, Planting[]>();
  const sowingOf = new Map<string, string>();
  for (const p of plantings) {
    const key = sowing({ ...p, stage: p.plantedOn ? 'planted' : 'planned' });
    sowingOf.set(p.id, key);
    if (p.plantedOn) continue;
    planned.set(key, [...(planned.get(key) ?? []), p]);
  }
  const placesFor = (s: Seedling) => planned.get(sowing({ ...s, stage: 'seedling' })) ?? [];
  const timeOf = (s: Seedling) => timeFor(asPlantedOut(s, plan, today), plan, today, collection);
  /** The bed as the moves so far leave it. */
  let there: (Placed & { id: string; plantedOn?: string })[] = plantings;

  /** Whether another crop is in the way of `own` where this plant was planned: one in the ground, or not planned to be. */
  const isHeld = (place: Planting, own: GroundTime) =>
    there.some(
      (p) =>
        sowingOf.get(p.id) !== sowingOf.get(place.id) &&
        overlaps(times.get(p.id)!, own) &&
        (p.plantedOn || !overlaps(times.get(p.id)!, times.get(place.id)!)) &&
        footprintsOverlap(p, place),
    );

  const replacing: Move[] = [];
  const others: Seedling[] = [];
  for (const s of inTrayOrder(garden.nursery, seedlingIds)) {
    const places = placesFor(s);
    const own = timeOf(s);
    const at = places.findIndex((p) => !isHeld(p, own));
    if (at < 0) {
      others.push(s);
      continue;
    }
    const [{ id }] = places.splice(at, 1);
    replacing.push({ seedlingId: s.id, replaces: id });
    there = there.map((p) => (p.id === id ? { ...p, plantedOn: today } : p));
    times.set(id, own);
  }

  /** Moves seedlings of one crop and time to free positions in the bed, which holds `among`. */
  const move = (
    seedlings: Seedling[],
    among: typeof there,
  ): { seedlingId: string; at: Point }[] => {
    const { cultivarId } = seedlings[0];
    const own = timeOf(seedlings[0]);
    const spots = freePositions(parent, among, cultivarId, seedlings.length, { of: times, own });
    if (spots.length === 0) return [];
    const added = spots.map((at, i) => {
      const { id } = seedlings[i];
      times.set(id, own);
      return { id, parentId, cultivarId, ...at, plantedOn: today };
    });
    there = [...among, ...added];
    return spots.map((at, i) => ({ seedlingId: seedlings[i].id, at }));
  };

  const unplanned = new Map<string, Seedling[]>();
  const moved = others.flatMap((s): Move[] => {
    const places = placesFor(s);
    if (places.length === 0) {
      const alike = JSON.stringify([s.cultivarId, timeOf(s)]);
      unplanned.set(alike, [...(unplanned.get(alike) ?? []), s]);
      return [];
    }
    // One at a time, as each also takes its planned plant out of the way.
    const [{ id: replaces }] = places;
    const moves = move(
      [s],
      there.filter((p) => p.id !== replaces),
    );
    if (moves.length > 0) places.shift();
    return moves.map((m) => ({ ...m, replaces }));
  });
  const added = [...unplanned.values()].flatMap((alike) => move(alike, there));
  return [...replacing, ...moved, ...added];
}
