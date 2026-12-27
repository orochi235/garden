import type { Cultivar } from './cultivars';
import { getCultivar } from './cultivars';
import type { Layout, ParentBounds } from './layout';
import type { NurseryState } from './nursery';
import { emptyNurseryState } from './nursery';

export type DisplayUnit = 'ft' | 'in' | 'm' | 'cm';

export type LayerId = 'ground' | 'blueprint' | 'structures' | 'zones' | 'plantings';

export interface Blueprint {
  imageData: string;
  x: number;
  y: number;
  scale: number;
  opacity: number;
}

export type StructureShape = 'rectangle' | 'circle';

export interface Structure {
  id: string;
  type: string;
  shape: StructureShape;
  x: number;
  y: number;
  width: number;
  length: number;
  rotation: number;
  color: string;
  label: string;
  zIndex: number;
  parentId: string | null;
  groupId: string | null;
  snapToGrid: boolean;
  surface: boolean;
  container: boolean;
  fill: FillType | null;
  layout: Layout | null;
  wallThicknessFt: number;
  /** When false, plantings inside this container render without being clipped to the container's interior. Default true. */
  clipChildren: boolean;
}

export type FillType = 'soil' | 'sand' | 'rocks' | 'peat' | 'potting-mix';

export const FILL_COLORS: Record<FillType, string> = {
  soil: '#5C4033',
  sand: '#D2B48C',
  rocks: '#8A8A8A',
  peat: '#6B5745',
  'potting-mix': '#1E1510',
};

export interface Zone {
  id: string;
  x: number;
  y: number;
  width: number;
  length: number;
  color: string;
  label: string;
  zIndex: number;
  parentId: string | null;
  soilType: string | null;
  sunExposure: string | null;
  layout: Layout | null;
  pattern: string | null;
}

export interface Planting {
  id: string;
  parentId: string;
  cultivarId: string;
  x: number;
  y: number;
  label: string;
  icon: string | null;
  /** The season plan entry this plant belongs to. */
  planEntryId?: string;
  /** ISO date. A plant without one is planned, not yet in the ground. */
  plantedOn?: string;
  /** ISO date, for a planted plant only: the day it came out of the ground, or is to. */
  outOn?: string;
}

export interface Garden {
  id: string;
  version: number;
  name: string;
  widthFt: number;
  lengthFt: number;
  gridCellSizeFt: number;
  displayUnit: DisplayUnit;
  groundColor: string;
  blueprint: Blueprint | null;
  structures: Structure[];
  zones: Zone[];
  plantings: Planting[];
  nursery: NurseryState;
  collection: Cultivar[];
}

let _idCounter = 0;
export function generateId(): string {
  return crypto.randomUUID?.() ?? `id-${++_idCounter}-${Date.now()}`;
}

export function createGarden(opts: { name: string; widthFt: number; lengthFt: number }): Garden {
  return {
    id: generateId(),
    version: 1,
    name: opts.name,
    widthFt: opts.widthFt,
    lengthFt: opts.lengthFt,
    gridCellSizeFt: 1,
    displayUnit: 'ft',
    groundColor: '#4A7C59',
    blueprint: null,
    structures: [],
    zones: [],
    plantings: [],
    nursery: emptyNurseryState(),
    collection: [],
  };
}

export const STRUCTURE_TYPE_LABELS: Record<string, string> = {
  'raised-bed': 'Raised Bed',
  pot: 'Pot',
  'felt-planter': 'Felt Planter',
  fence: 'Fence',
  trellis: 'Trellis',
  path: 'Path',
  patio: 'Patio',
};

export function structureTypeLabel(type: string): string {
  return STRUCTURE_TYPE_LABELS[type] ?? type;
}

/** What a view calls a bed or zone: its label, or its type while it has none. */
export function parentLabel(parent: Structure | Zone): string {
  return parent.label || ('type' in parent ? structureTypeLabel(parent.type) : 'Zone');
}

const DEFAULT_STRUCTURE_COLORS: Record<string, string> = {
  'raised-bed': '#8B6914',
  pot: '#C75B39',
  'felt-planter': '#3A3A3A',
  fence: '#5C4033',
  trellis: '#8B7355',
  path: '#D4C4A8',
  patio: '#A0926B',
};

const DEFAULT_STRUCTURE_SHAPES: Record<string, StructureShape> = {
  pot: 'circle',
  'felt-planter': 'circle',
};

const SURFACE_TYPES = new Set(['patio', 'path']);
/**
 * Structure types that hold plantings. The cell-grid occupancy / conflict
 * overlay machinery only fires on these. Add a type here to make it plantable.
 */
export const PLANTABLE_TYPES: ReadonlySet<string> = new Set(['raised-bed', 'pot', 'felt-planter']);
const CONTAINER_TYPES = PLANTABLE_TYPES;

export const DEFAULT_WALL_THICKNESS_FT: Record<string, number> = {
  'raised-bed': 1 / 12,
  pot: 0.06,
  'felt-planter': 0.04,
};

/** `base N`, one past the highest N that `base` or `base N` already has among `labels`. */
export function numberedLabel(base: string, labels: Iterable<string>): string {
  let max = 0;
  for (const l of labels) {
    if (l === base) max = Math.max(max, 1);
    else if (l.startsWith(`${base} `)) {
      const n = Number(l.slice(base.length + 1));
      if (Number.isInteger(n) && n > 0) max = Math.max(max, n);
    }
  }
  return `${base} ${max + 1}`;
}

/** Every structure and zone label in `garden`: what `numberedLabel` counts against. */
export function objectLabels(garden: Pick<Garden, 'structures' | 'zones'>): string[] {
  return [...garden.structures, ...garden.zones].map((o) => o.label);
}

export function createStructure(opts: {
  type: string;
  label?: string;
  x: number;
  y: number;
  width: number;
  length: number;
  shape?: StructureShape;
  color?: string;
  groupId?: string;
}): Structure {
  return {
    id: generateId(),
    type: opts.type,
    shape: opts.shape ?? DEFAULT_STRUCTURE_SHAPES[opts.type] ?? 'rectangle',
    x: opts.x,
    y: opts.y,
    width: opts.width,
    length: opts.length,
    rotation: 0,
    color: opts.color ?? DEFAULT_STRUCTURE_COLORS[opts.type] ?? '#8B6914',
    label: opts.label ?? structureTypeLabel(opts.type),
    zIndex: 0,
    parentId: null,
    groupId: opts.groupId ?? null,
    snapToGrid: true,
    surface: SURFACE_TYPES.has(opts.type),
    container: CONTAINER_TYPES.has(opts.type),
    fill: CONTAINER_TYPES.has(opts.type) ? 'soil' : null,
    layout:
      opts.type === 'pot' || opts.type === 'felt-planter'
        ? { type: 'single' }
        : opts.type === 'raised-bed'
          ? { type: 'cell-grid', cellSizeFt: 1 / 6 }
          : null,
    wallThicknessFt: DEFAULT_WALL_THICKNESS_FT[opts.type] ?? 0,
    clipChildren: true,
  };
}

export function createZone(opts: {
  label?: string;
  x: number;
  y: number;
  width: number;
  length: number;
  color?: string;
  pattern?: string | null;
}): Zone {
  return {
    id: generateId(),
    x: opts.x,
    y: opts.y,
    width: opts.width,
    length: opts.length,
    color: opts.color ?? '#7FB06944',
    label: opts.label ?? 'Zone',
    zIndex: 0,
    parentId: null,
    soilType: null,
    sunExposure: null,
    layout: { type: 'cell-grid', cellSizeFt: 1 / 6 },
    pattern: opts.pattern ?? null,
  };
}

export function createPlanting(opts: {
  parentId: string;
  x: number;
  y: number;
  cultivarId: string;
  planEntryId?: string;
  plantedOn?: string;
  outOn?: string;
  label?: string;
}): Planting {
  const cultivar = getCultivar(opts.cultivarId);
  return {
    id: generateId(),
    parentId: opts.parentId,
    cultivarId: opts.cultivarId,
    x: opts.x,
    y: opts.y,
    label: opts.label ?? cultivar?.name ?? opts.cultivarId,
    icon: null,
    ...(opts.planEntryId !== undefined && { planEntryId: opts.planEntryId }),
    ...(opts.plantedOn !== undefined && { plantedOn: opts.plantedOn }),
    ...(opts.outOn !== undefined && { outOn: opts.outOn }),
  };
}

/** Whether a zone is one to keep plants out of. */
export const isExclusionZone = ({ pattern }: Pick<Zone, 'pattern'>) => pattern === 'crosshatch';

/** What a copy of a structure or zone takes from it, wherever the copy goes. */
export const structureLook = ({ type, width, length, shape, color }: Structure) => ({
  type,
  width,
  length,
  shape,
  color,
});
export const zoneLook = ({ width, length, color, pattern }: Zone) => ({
  width,
  length,
  color,
  pattern,
});

/** Return the inner plantable bounds of a structure, inset by wall thickness. */
export function getPlantableBounds(s: {
  x: number;
  y: number;
  width: number;
  length: number;
  shape?: string;
  wallThicknessFt?: number;
}): ParentBounds {
  const wall = s.wallThicknessFt ?? 0;
  const inset = wall * 2;
  return {
    x: s.x + wall,
    y: s.y + wall,
    width: Math.max(0, s.width - inset),
    length: Math.max(0, s.length - inset),
    shape: (s.shape === 'circle' ? 'circle' : 'rectangle') as 'rectangle' | 'circle',
  };
}
