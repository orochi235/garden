/**
 * Cell-grid occupancy model for the `cell-grid` layout strategy.
 *
 * The grid divides a container into uniform-size square cells. A planting's
 * footprint disk *touches* a cell when the cell's square overlaps the disk;
 * touched cells are *occupied*. A plant dropped or added by itself goes to the
 * nearest place where it touches no occupied cell, if there is one. "Place…"
 * and "Plant out…" go by distance instead (`bedSpace.ts`), so plants that are
 * clear of each other can share a cell there. A separate overlay derives
 * footprint conflicts (cells shared by two plants whose footprints overlap) and
 * spacing conflicts (cells of a plant that another's spacing radius reaches).
 * Sharing a cell alone is neither. Plants compete only while both are in the
 * ground, so callers leave out the others or say when each one is there.
 */
import { getCultivar } from './cultivars';
import { ALWAYS, type GroundTime, overlaps } from './groundTime';
import type { ParentBounds } from './layout';
import type { Planting } from './types';

export interface CellRef {
  /** Column index (0-based, left to right). */
  col: number;
  /** Row index (0-based, top to bottom). */
  row: number;
  /** World x of cell's center. */
  x: number;
  /** World y of cell's center. */
  y: number;
}

export type CellKey = `${number},${number}`;

export function cellKey(col: number, row: number): CellKey {
  return `${col},${row}`;
}

/**
 * Generate cells inside a container's plantable bounds.
 *
 * For rectangular containers: every cell whose square fits inside the
 * rectangle. For circular containers: only cells whose entire square fits
 * inside the inscribed circle (corners must all be within radius). Cells
 * partially outside the boundary are excluded.
 *
 * Cells are anchored so the grid is centered on the container, with any
 * leftover space split evenly into a margin on each side.
 */
export function validCellsForContainer(bounds: ParentBounds, cellSizeFt: number): CellRef[] {
  if (cellSizeFt <= 0) return [];
  const cols = Math.floor(bounds.width / cellSizeFt);
  const rows = Math.floor(bounds.length / cellSizeFt);
  const offsetX = (bounds.width - cols * cellSizeFt) / 2;
  const offsetY = (bounds.length - rows * cellSizeFt) / 2;
  const out: CellRef[] = [];
  const isCircle = bounds.shape === 'circle';
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.length / 2;
  // For circles we use the inscribed circle (radius = min half-extent).
  const r = Math.min(bounds.width, bounds.length) / 2;
  const r2 = r * r;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x0 = bounds.x + offsetX + col * cellSizeFt;
      const y0 = bounds.y + offsetY + row * cellSizeFt;
      const x1 = x0 + cellSizeFt;
      const y1 = y0 + cellSizeFt;
      if (isCircle) {
        // All four corners must be inside the inscribed circle.
        const corners = [
          [x0, y0],
          [x1, y0],
          [x0, y1],
          [x1, y1],
        ];
        let allInside = true;
        for (const [px, py] of corners) {
          const dx = px - cx;
          const dy = py - cy;
          if (dx * dx + dy * dy > r2) {
            allInside = false;
            break;
          }
        }
        if (!allInside) continue;
      }
      out.push({ col, row, x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
    }
  }
  return out;
}

/** Square feet by which a disk must reach into a cell, so that rounding can't decide a tangent. */
const TANGENT_FT2 = 1e-6;
/** Feet by which two plants must overlap, for the same reason. */
const TOLERANCE_FT = 1e-6;

/**
 * Cells whose square overlaps the disk centered at (cx, cy) with radius r. One that only touches the
 * edge doesn't. Two plants that are clear of each other can still share a cell, each in its own part.
 *
 * Uses the closest-point-on-rect-to-circle-center distance test. Returns
 * a Set keyed by `${col},${row}` so callers can union/intersect with other
 * cell sets cheaply.
 */
export function cellsTouchingCircle(
  cx: number,
  cy: number,
  r: number,
  cellSizeFt: number,
  validCells: readonly CellRef[],
): Set<CellKey> {
  const out = new Set<CellKey>();
  if (r <= 0 || cellSizeFt <= 0) return out;
  const r2 = r * r;
  const half = cellSizeFt / 2;
  for (const cell of validCells) {
    // Distance from circle center to nearest point on the cell's square.
    const dx = Math.max(Math.abs(cx - cell.x) - half, 0);
    const dy = Math.max(Math.abs(cy - cell.y) - half, 0);
    if (dx * dx + dy * dy < r2 - TANGENT_FT2) {
      out.add(cellKey(cell.col, cell.row));
    }
  }
  return out;
}

interface PlantFootprint {
  x: number;
  y: number;
  /** Footprint radius in world feet. */
  rFootprint: number;
  /** Spacing radius in world feet (≥ rFootprint). */
  rSpacing: number;
}

/**
 * Resolve a planting to its footprint + spacing radii via the cultivar
 * database. Skips plantings whose cultivar is unknown.
 *
 * `originX` / `originY` are the parent's plantable-bounds origin so we can
 * convert from parent-local planting coords to world coords if needed; the
 * caller can pass the planting's already-resolved world coords by setting
 * origin to (0, 0).
 */
export function resolveFootprint(
  planting: Pick<Planting, 'cultivarId' | 'x' | 'y'>,
  originX = 0,
  originY = 0,
): PlantFootprint | null {
  const cultivar = getCultivar(planting.cultivarId);
  if (!cultivar) return null;
  const fp = cultivar.footprintFt ?? 0.5;
  const sp = Math.max(fp, cultivar.spacingFt ?? fp);
  return {
    x: originX + planting.x,
    y: originY + planting.y,
    rFootprint: fp / 2,
    rSpacing: sp / 2,
  };
}

/** A plant with no time is always in the ground. */
export type OccupancyPlant = PlantFootprint & {
  time?: GroundTime;
  /** One that is hidden conflicts only with those dragged. */
  is?: 'hidden' | 'dragged';
};

export interface OccupancyInputs {
  bounds: ParentBounds;
  cellSizeFt: number;
  /** Plantings in WORLD coords (already offset by the parent's origin). */
  plantings: OccupancyPlant[];
}

export interface OccupancyResult {
  /** Cells eligible to host a planting (inside the container). */
  validCells: CellRef[];
  /** Cells touched by at least one plant footprint. */
  occupied: Set<CellKey>;
  /** Cells touched by two plants whose footprints overlap. */
  footprintConflict: Set<CellKey>;
  /** Cells of a plant that another's spacing zone reaches (excludes footprintConflict). */
  spacingConflict: Set<CellKey>;
  /** The plants that conflict with another in any cell. */
  conflicting: Set<OccupancyPlant>;
}

/**
 * Compute occupancy + conflict overlays for a container.
 *
 *   - For each plant, compute the cells touched by its footprint and spacing.
 *   - A cell is `footprintConflict` if two plants' footprints both touch it,
 *     and those footprints overlap.
 *   - A cell is `spacingConflict` if one plant's spacing and another's footprint
 *     both touch it, and those overlap, but it's not already in footprintConflict.
 *   - Two plants that are never in the ground together conflict in neither way.
 */
export function computeOccupancy(input: OccupancyInputs): OccupancyResult {
  const validCells = validCellsForContainer(input.bounds, input.cellSizeFt);
  const occupied = new Set<CellKey>();
  const footprintConflict = new Set<CellKey>();
  const spacingConflict = new Set<CellKey>();

  // Per-plant footprint and spacing cell sets.
  const footprintSets: Set<CellKey>[] = [];
  const spacingSets: Set<CellKey>[] = [];
  for (const p of input.plantings) {
    footprintSets.push(cellsTouchingCircle(p.x, p.y, p.rFootprint, input.cellSizeFt, validCells));
    spacingSets.push(cellsTouchingCircle(p.x, p.y, p.rSpacing, input.cellSizeFt, validCells));
  }

  for (const set of footprintSets) {
    for (const k of set) occupied.add(k);
  }

  const conflicting = new Set<OccupancyPlant>();
  const canConflict = (a: OccupancyPlant, b: OccupancyPlant) =>
    a.is === 'hidden' ? b.is === 'dragged' : b.is !== 'hidden' || a.is === 'dragged';

  // Plants clear of each other can still reach into the same cell, so the distance decides.
  for (const [i, a] of input.plantings.entries()) {
    for (const [j, b] of input.plantings.entries()) {
      if (i === j || !canConflict(a, b) || !overlaps(a.time ?? ALWAYS, b.time ?? ALWAYS)) continue;
      const apart = Math.hypot(a.x - b.x, a.y - b.y) + TOLERANCE_FT;
      const overlap = apart < a.rFootprint + b.rFootprint;
      if (!overlap && apart >= a.rSpacing + b.rFootprint) continue;
      for (const k of footprintSets[j]) {
        if (overlap && footprintSets[i].has(k)) footprintConflict.add(k);
        else if (spacingSets[i].has(k)) spacingConflict.add(k);
        else continue;
        conflicting.add(a).add(b);
      }
    }
  }
  for (const k of footprintConflict) spacingConflict.delete(k);

  return { validCells, occupied, footprintConflict, spacingConflict, conflicting };
}

/**
 * True iff placing a new footprint at (x, y) with radius r would touch only
 * cells that are NOT already occupied. Use this from placement code to gate
 * commits.
 */
export function canPlaceFootprint(
  bounds: ParentBounds,
  cellSizeFt: number,
  occupied: Set<CellKey>,
  cx: number,
  cy: number,
  rFootprint: number,
): boolean {
  const validCells = validCellsForContainer(bounds, cellSizeFt);
  const wanted = cellsTouchingCircle(cx, cy, rFootprint, cellSizeFt, validCells);
  if (wanted.size === 0) return false;
  for (const k of wanted) {
    if (occupied.has(k)) return false;
  }
  return true;
}

/**
 * Find the cell center nearest to `(preferX, preferY)` (in world coords)
 * whose footprint disk doesn't overlap any cell already in `occupied`.
 * Returns null when no valid cell fits.
 */
export function nearestFreeCellCenter(
  bounds: ParentBounds,
  cellSizeFt: number,
  occupied: Set<CellKey>,
  rFootprint: number,
  preferX: number,
  preferY: number,
): { x: number; y: number } | null {
  const validCells = validCellsForContainer(bounds, cellSizeFt);
  if (validCells.length === 0) return null;
  const sorted = [...validCells].sort((a, b) => {
    const da = (a.x - preferX) ** 2 + (a.y - preferY) ** 2;
    const db = (b.x - preferX) ** 2 + (b.y - preferY) ** 2;
    return da - db;
  });
  for (const cell of sorted) {
    const wanted = cellsTouchingCircle(cell.x, cell.y, rFootprint, cellSizeFt, validCells);
    let clear = true;
    for (const k of wanted) {
      if (occupied.has(k)) {
        clear = false;
        break;
      }
    }
    if (clear) return { x: cell.x, y: cell.y };
  }
  return null;
}
