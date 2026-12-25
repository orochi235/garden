import { computeOccupancy, nearestFreeCellCenter, resolveFootprint } from '../model/cellOccupancy';
import type { Cultivar } from '../model/cultivars';
import { getBuiltinCultivar } from '../model/cultivars';
import { emptyNurseryState } from '../model/nursery';
import type { Garden, Structure, Zone } from '../model/types';
import { getPlantableBounds, PLANTABLE_TYPES } from '../model/types';
import { gardenToSerializedScene, sceneToGarden, splitBase } from '../scene/gardenConverters';
import { createGardenScene, type GardenBase, upgradeGardenSave } from '../scene/gardenScene';
import { reportSave, reportUnreadable } from '../store/saveStatusStore';

/**
 * Project the collection to the on-disk form: builtin cultivars become
 * `{ id }` references; custom cultivars (id not in the global database)
 * keep their full data so the file is self-contained for them.
 *
 * The runtime shape stays `Cultivar[]` — we re-hydrate on deserialize.
 * Older files with full Cultivar objects for builtins are still accepted.
 */
function projectCollectionForExport(
  collection: Cultivar[] | undefined,
): Array<{ id: string } | Cultivar> {
  return (collection ?? []).map((c) => (getBuiltinCultivar(c.id) ? { id: c.id } : c));
}

function hydrateCollection(raw: unknown): Cultivar[] {
  if (!Array.isArray(raw)) return [];
  const out: Cultivar[] = [];
  for (const entry of raw) {
    const id =
      (entry as { id?: string } | string | null)?.constructor === String
        ? (entry as unknown as string)
        : (entry as { id?: string } | null)?.id;
    if (!id) continue;
    const builtin = getBuiltinCultivar(id);
    if (builtin) {
      out.push(builtin);
      continue;
    }
    // Custom cultivar — must have the full Cultivar shape inline.
    if (
      typeof entry === 'object' &&
      entry !== null &&
      typeof (entry as Cultivar).color === 'string'
    ) {
      out.push(entry as Cultivar);
    }
  }
  return out;
}

/**
 * Serialize to the scene-native on-disk format: the non-spatial base plus a
 * `scene: SerializedScene` (drops the `structures`/`zones`/`plantings` arrays).
 * Nested poses are stored parent-local inside the scene, so the file round-trips
 * losslessly through kit composition. Older garden-array files still load (see
 * `deserializeGarden`). Builtin cultivars are projected to `{ id }` refs.
 */
export function serializeGarden(garden: Garden): string {
  const base = splitBase(garden);
  return JSON.stringify(
    {
      ...base,
      // `nursery` is no longer part of GardenBase (scene-backed separately), so
      // re-include it explicitly so the on-disk file stays self-contained.
      nursery: garden.nursery,
      collection: projectCollectionForExport(garden.collection),
      scene: gardenToSerializedScene(garden),
    },
    null,
    2,
  );
}

export function deserializeGarden(json: string): Garden {
  const data = JSON.parse(json);
  // Legacy field migrations are array-guarded → no-op on new-format data.
  migrateHeightToLength(data);
  stripLegacyFields(data);
  if (!data.version || !data.name || data.widthFt == null || data.lengthFt == null) {
    throw new Error('Invalid garden file: missing required fields');
  }
  // Migrate legacy `seedStarting` field (the old name for the nursery
  // mode-state) to `nursery`. Keeps older .garden files loadable.
  if (data && typeof data === 'object' && data.seedStarting && !data.nursery) {
    data.nursery = data.seedStarting;
    delete data.seedStarting;
  }
  if (!data.nursery) data.nursery = emptyNurseryState();
  data.collection = hydrateCollection(data.collection);

  // New (scene-native) format: reconstruct the spatial arrays from the
  // serialized scene by loading it into a throwaway instance, then composing a
  // Garden via sceneToGarden. Nested poses are stored parent-local, so the
  // converter composes them back to world coords (Phase 2/4 frame handling).
  // This path does NOT run snapPlantingsToCellGrid (the scene is authoritative).
  if (data.scene != null) {
    // `nursery` is no longer part of GardenBase (it is scene-backed separately),
    // so pull it out of the base and re-attach it to the composed garden.
    const { scene: serialized, nursery, ...base } = data;
    const scene = createGardenScene([]);
    scene.loadState(upgradeGardenSave(serialized));
    return { ...sceneToGarden(scene, base as GardenBase), nursery };
  }

  // Legacy (garden-array) format.
  migrateLayoutsToCellGrid(data as Garden);
  snapPlantingsToCellGrid(data as Garden);
  return data as Garden;
}

const DEFAULT_CELL_SIZE_FT = 1 / 6; // 2 inches

/**
 * Give plantable structures (and zones) a default cell-grid layout when they
 * load without one — covers files saved before cell-grid existed and files
 * with the legacy `arrangement: ...` shape that's no longer in the model.
 * Existing valid layouts (`single`, `snap-points`, `grid`, `cell-grid`)
 * are preserved.
 */
function migrateLayoutsToCellGrid(garden: Garden): void {
  const KNOWN_LAYOUT_TYPES = new Set(['single', 'grid', 'cell-grid', 'snap-points']);
  for (const s of garden.structures) {
    if (!PLANTABLE_TYPES.has(s.type)) continue;
    const t = s.layout?.type;
    if (t && KNOWN_LAYOUT_TYPES.has(t)) continue;
    // Pots and felt-planters keep their classic 'single' default; raised-beds
    // (and anything else plantable) get cell-grid.
    if (s.type === 'pot' || s.type === 'felt-planter') {
      s.layout = { type: 'single' };
    } else {
      s.layout = { type: 'cell-grid', cellSizeFt: DEFAULT_CELL_SIZE_FT };
    }
  }
  for (const z of garden.zones) {
    const t = z.layout?.type;
    if (t && KNOWN_LAYOUT_TYPES.has(t)) continue;
    z.layout = { type: 'cell-grid', cellSizeFt: DEFAULT_CELL_SIZE_FT };
  }
}

/**
 * For each plant in a `cell-grid` parent, snap its position to the nearest
 * valid cell that doesn't conflict with already-snapped plants. Walks plants
 * in array order; earlier plants claim their cells first. Plants whose
 * cultivar isn't built in are left in place.
 */
function snapPlantingsToCellGrid(garden: Garden): void {
  const parents = new Map<string, Structure | Zone>();
  for (const s of garden.structures) parents.set(s.id, s);
  for (const z of garden.zones) parents.set(z.id, z);

  // Per-parent footprint accumulator (world coords) for the running occupancy.
  const placedByParent = new Map<string, ReturnType<typeof resolveFootprint>[]>();

  for (const p of garden.plantings) {
    const parent = parents.get(p.parentId);
    if (parent?.layout?.type !== 'cell-grid') continue;
    const cultivar = getBuiltinCultivar(p.cultivarId);
    if (!cultivar) continue;
    const cellSize = parent.layout.cellSizeFt;
    const bounds = getPlantableBounds(parent as Parameters<typeof getPlantableBounds>[0]);
    const placed = (placedByParent.get(p.parentId) ?? []).filter(
      (f): f is NonNullable<typeof f> => f !== null,
    );
    const { occupied } = computeOccupancy({ bounds, cellSizeFt: cellSize, plantings: placed });
    const r = (cultivar.footprintFt ?? 0.5) / 2;
    const worldX = parent.x + p.x;
    const worldY = parent.y + p.y;
    const cell = nearestFreeCellCenter(bounds, cellSize, occupied, r, worldX, worldY);
    if (cell) {
      p.x = cell.x - parent.x;
      p.y = cell.y - parent.y;
    }
    const fp = resolveFootprint({ cultivarId: p.cultivarId, x: p.x, y: p.y }, parent.x, parent.y);
    if (fp) placedByParent.set(p.parentId, [...placed, fp]);
  }
}

/**
 * Strip dead legacy fields at load. Structures once carried `arrangement`,
 * `trellisEdge`, `pattern` (none in the `Structure` model, read nowhere); zones
 * once carried `arrangement` (not in the `Zone` model). Older files still have
 * them; drop them so the in-memory garden matches the type and round-trips
 * cleanly through the Scene. (`pattern` IS a valid Zone field — never strip it
 * from zones.)
 */
function stripLegacyFields(data: Record<string, unknown>): void {
  if (Array.isArray(data.structures)) {
    for (const s of data.structures as Record<string, unknown>[]) {
      delete s.arrangement;
      delete s.trellisEdge;
      delete s.pattern;
    }
  }
  if (Array.isArray(data.zones)) {
    for (const z of data.zones as Record<string, unknown>[]) {
      delete z.arrangement;
    }
  }
}

function migrateHeightToLength(data: Record<string, unknown>): void {
  if (data.lengthFt == null && data.heightFt != null) {
    data.lengthFt = data.heightFt;
    delete data.heightFt;
  }
  for (const arr of [data.structures, data.zones]) {
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      if (
        item &&
        typeof item === 'object' &&
        (item as Record<string, unknown>).length == null &&
        (item as Record<string, unknown>).height != null
      ) {
        (item as Record<string, unknown>).length = (item as Record<string, unknown>).height;
        delete (item as Record<string, unknown>).height;
      }
    }
  }
}

export function downloadGarden(garden: Garden): void {
  const json = serializeGarden(garden);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${garden.name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.garden`;
  a.click();
  URL.revokeObjectURL(url);
}

export function openGardenFile(): Promise<Garden> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.garden,.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return reject(new Error('No file selected'));
      const reader = new FileReader();
      reader.onload = () => {
        try {
          resolve(deserializeGarden(reader.result as string));
        } catch (e) {
          reject(e);
        }
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    };
    input.click();
  });
}

const AUTOSAVE_KEY = 'garden-planner-autosave';
const DAMAGED_KEY = `${AUTOSAVE_KEY}-damaged`;
const COLLECTION_KEY = 'garden-planner-collection';
const WELCOME_KEY = 'garden-planner-welcome-seen';

export function welcomeSeen(): boolean {
  try {
    return localStorage.getItem(WELCOME_KEY) != null;
  } catch {
    return false;
  }
}

export function markWelcomeSeen(): void {
  try {
    localStorage.setItem(WELCOME_KEY, '1');
  } catch {
    // ignore
  }
}

export function persistCollection(collection: unknown): void {
  reportSave(
    'collection',
    write(COLLECTION_KEY, () => JSON.stringify(collection)),
  );
}

export function loadPersistedCollection<T>(): T | null {
  try {
    return JSON.parse(localStorage.getItem(COLLECTION_KEY) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

/** Stores what `text` makes, and says whether it did: a browser may be full, or allow no storage. */
function write(key: string, text: () => string): boolean {
  try {
    localStorage.setItem(key, text());
    return true;
  } catch {
    return false;
  }
}

/** A stored garden that couldn't be read, until its text is kept under another key. */
let damaged: string | null = null;

/** Saves the garden in the browser, and reports whether that worked. Never throws. */
export function autosave(garden: Garden): void {
  if (damaged !== null && keepDamaged(damaged)) damaged = null;
  // While the damaged text has no other copy, nothing is saved over it.
  const saved = damaged === null && write(AUTOSAVE_KEY, () => serializeGarden(garden));
  reportSave('garden', saved);
}

/** Whether `text` is stored under a key of its own, which this gives it if it can. */
function keepDamaged(text: string): boolean {
  try {
    let key = DAMAGED_KEY;
    for (let n = 2; localStorage.getItem(key) !== null; n++) {
      if (localStorage.getItem(key) === text) return true;
      key = `${DAMAGED_KEY}-${n}`;
    }
    return write(key, () => text);
  } catch {
    return false;
  }
}

function autosaved(): string | null {
  try {
    return localStorage.getItem(AUTOSAVE_KEY);
  } catch {
    return null;
  }
}

export function hasAutosave(): boolean {
  return autosaved() !== null;
}

/**
 * The garden saved in the browser, passed through `prepare`, or null if there is none. One that
 * can't be read is reported, and its text is kept before another garden is saved over it.
 */
export function loadAutosave(prepare = (garden: Garden) => garden): Garden | null {
  const json = autosaved();
  if (!json) return null;
  try {
    return prepare(deserializeGarden(json));
  } catch {
    damaged = json;
    reportUnreadable('garden');
    return null;
  }
}
