import { generateId } from './types';

export type CellSize = 'small' | 'medium' | 'large';
export type CellState = 'empty' | 'sown' | 'transplanted';

export interface TraySlot {
  state: CellState;
  /** Reference to the seedling occupying this slot (when state !== 'empty'). */
  seedlingId: string | null;
}

export interface Tray {
  id: string;
  label: string;
  rows: number;
  cols: number;
  /** Cell pitch in inches (the inner cell size). */
  cellSize: CellSize;
  /** Inches between cell centers (computed from cellSize but stored for custom trays). */
  cellPitchIn: number;
  /** Outer tray dimensions in inches. */
  widthIn: number;
  heightIn: number;
  /** Row-major: slots[row * cols + col]. */
  slots: TraySlot[];
}

export interface Seedling {
  id: string;
  cultivarId: string;
  /** Where this seedling currently lives. Null if transplanted-out (history only). */
  trayId: string | null;
  /** Cell address within `trayId` (null if not in a tray). */
  row: number | null;
  col: number | null;
  /** Optional user-set override for the cell label. */
  labelOverride: string | null;
  /** The season plan entry this seedling belongs to. */
  planEntryId?: string;
  /** The day it began hardening off, as an ISO date. */
  hardeningSince?: string;
}

export interface NurseryState {
  trays: Tray[];
  seedlings: Seedling[];
}

export const CELL_PITCH_IN: Record<CellSize, number> = {
  small: 1.1,
  medium: 1.5,
  large: 2.0,
};

/** Fixed padding between the outer tray edge and the cell grid, on every side. */
export const TRAY_PADDING_IN = 0.35;

function emptySlot(): TraySlot {
  return { state: 'empty', seedlingId: null };
}

export function createTray(opts: {
  rows: number;
  cols: number;
  cellSize: CellSize;
  label: string;
  cellPitchIn?: number;
  /** Outer tray width in inches. Defaults to cols * cellPitchIn. */
  widthIn?: number;
  /** Outer tray height in inches. Defaults to rows * cellPitchIn. */
  heightIn?: number;
}): Tray {
  const nominalPitch = opts.cellPitchIn ?? CELL_PITCH_IN[opts.cellSize];
  const widthIn = opts.widthIn ?? opts.cols * nominalPitch + 2 * TRAY_PADDING_IN;
  const heightIn = opts.heightIn ?? opts.rows * nominalPitch + 2 * TRAY_PADDING_IN;
  // Subdivide the interior (after fixed padding) evenly; cells stay square via min().
  const pitch = Math.min(
    (widthIn - 2 * TRAY_PADDING_IN) / opts.cols,
    (heightIn - 2 * TRAY_PADDING_IN) / opts.rows,
  );
  const slots = Array.from({ length: opts.rows * opts.cols }, emptySlot);
  return {
    id: generateId(),
    label: opts.label,
    rows: opts.rows,
    cols: opts.cols,
    cellSize: opts.cellSize,
    cellPitchIn: pitch,
    widthIn,
    heightIn,
    slots,
  };
}

/** Inches of slack between the outer tray edge and the cell grid on each side. */
export function trayInteriorOffsetIn(tray: Tray): { x: number; y: number } {
  return {
    x: Math.max(0, (tray.widthIn - tray.cols * tray.cellPitchIn) / 2),
    y: Math.max(0, (tray.heightIn - tray.rows * tray.cellPitchIn) / 2),
  };
}

export function createSeedling(opts: {
  cultivarId: string;
  trayId?: string | null;
  row?: number | null;
  col?: number | null;
  planEntryId?: string;
}): Seedling {
  return {
    id: generateId(),
    cultivarId: opts.cultivarId,
    trayId: opts.trayId ?? null,
    row: opts.row ?? null,
    col: opts.col ?? null,
    labelOverride: null,
    ...(opts.planEntryId !== undefined && { planEntryId: opts.planEntryId }),
  };
}

export function emptyNurseryState(): NurseryState {
  return { trays: [], seedlings: [] };
}

export function getCell(tray: Tray, row: number, col: number): TraySlot | undefined {
  if (row < 0 || row >= tray.rows || col < 0 || col >= tray.cols) return undefined;
  return tray.slots[row * tray.cols + col];
}

/** How many of a tray's cells can be sown. */
export function emptyCellCount(tray: Tray): number {
  return tray.slots.filter((slot) => slot.state !== 'sown').length;
}

export function setCell(tray: Tray, row: number, col: number, slot: TraySlot): Tray {
  if (row < 0 || row >= tray.rows || col < 0 || col >= tray.cols) return tray;
  const idx = row * tray.cols + col;
  const slots = tray.slots.slice();
  slots[idx] = slot;
  return { ...tray, slots };
}

/** The nursery without these seedlings, and their cells empty. The same object if it has none of them. */
export function withoutSeedlings(nursery: NurseryState, ids: ReadonlySet<string>): NurseryState {
  const seedlings = nursery.seedlings.filter((s) => !ids.has(s.id));
  if (seedlings.length === nursery.seedlings.length) return nursery;
  const isGone = (slot: TraySlot) => slot.seedlingId !== null && ids.has(slot.seedlingId);
  const trays = nursery.trays.map((tray) =>
    tray.slots.some(isGone)
      ? {
          ...tray,
          slots: tray.slots.map(
            (slot): TraySlot => (isGone(slot) ? { state: 'empty', seedlingId: null } : slot),
          ),
        }
      : tray,
  );
  return { ...nursery, trays, seedlings };
}

interface Cell {
  row: number;
  col: number;
}

/** By row, and then by column, as a tray is read. */
export const inReadingOrder = (
  a: Pick<Seedling, 'row' | 'col'>,
  b: Pick<Seedling, 'row' | 'col'>,
) => (a.row ?? 0) - (b.row ?? 0) || (a.col ?? 0) - (b.col ?? 0);

/**
 * Empty cells for seedlings that were in the cells `from`, one for each as far as there are any. They
 * keep their arrangement, as near as it fits to where it was, and otherwise take the first cells left.
 */
export function cellsToPasteIn(tray: Tray, from: Cell[]): Cell[] {
  const isEmpty = ({ row, col }: Cell) => {
    const slot = getCell(tray, row, col);
    return slot !== undefined && slot.state !== 'sown';
  };
  const shifts: Cell[] = [];
  for (let row = -tray.rows; row <= tray.rows; row++) {
    for (let col = -tray.cols; col <= tray.cols; col++) shifts.push({ row, col });
  }
  // Of two as near, the one to the right, and then the one below.
  shifts.sort(
    (a, b) => Math.hypot(a.row, a.col) - Math.hypot(b.row, b.col) || b.col - a.col || b.row - a.row,
  );
  const isOneEach = new Set(from.map(({ row, col }) => `${row},${col}`)).size === from.length;
  for (const by of isOneEach ? shifts : []) {
    const cells = from.map(({ row, col }) => ({ row: row + by.row, col: col + by.col }));
    if (cells.every(isEmpty)) return cells;
  }
  return tray.slots
    .map((_, i) => ({ row: Math.floor(i / tray.cols), col: i % tray.cols }))
    .filter(isEmpty)
    .slice(0, from.length);
}
