import { isDate } from '@eric/planner';
import { computeOccupancy, nearestFreeCellCenter, resolveFootprint } from '../model/cellOccupancy';
import type { Cultivar } from '../model/cultivars';
import { getBuiltinCultivar } from '../model/cultivars';
import { emptyNurseryState } from '../model/nursery';
import type { Garden, Structure, Zone } from '../model/types';
import { getPlantableBounds, PLANTABLE_TYPES } from '../model/types';
import { gardenToSerializedScene, sceneToGarden, splitBase } from '../scene/gardenConverters';
import { createGardenScene, type GardenBase, upgradeGardenSave } from '../scene/gardenScene';
import {
  removeUnreadable,
  reportSave,
  reportUnreadable,
  type Unreadable,
  useSaveStatusStore,
} from '../store/saveStatusStore';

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

/** The collection a file or the browser holds, without any entry that can't be used. */
function hydrateCollection(raw: unknown): Cultivar[] {
  if (!Array.isArray(raw)) return [];
  const out: Cultivar[] = [];
  for (const entry of raw) {
    const id: unknown = typeof entry === 'string' ? entry : entry?.id;
    if (typeof id !== 'string' || !id) continue;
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

const GARDEN_VERSION = 1;

/** The garden may be sound, but only a newer version can read it. */
export class NewerGardenError extends Error {}

export function deserializeGarden(json: string): Garden {
  const data = JSON.parse(json);
  if (typeof data?.version === 'number' && data.version > GARDEN_VERSION) {
    throw new NewerGardenError('This garden was saved by a newer version of Garden Planner.');
  }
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
    return dropBadPlanFields({ ...sceneToGarden(scene, base as GardenBase), nursery });
  }

  // Legacy (garden-array) format.
  migrateLayoutsToCellGrid(data as Garden);
  snapPlantingsToCellGrid(data as Garden);
  return dropBadPlanFields(data as Garden);
}

/** Removes a plan entry or a date that isn't one, and a day out of the ground before the planting. */
function dropBadPlanFields(garden: Garden): Garden {
  for (const p of [...garden.plantings, ...(garden.nursery.seedlings ?? [])]) {
    if (typeof p.planEntryId !== 'string' || !p.planEntryId) delete p.planEntryId;
  }
  for (const p of garden.plantings) {
    if (typeof p.plantedOn !== 'string' || !isDate(p.plantedOn)) delete p.plantedOn;
    const { plantedOn, outOn } = p;
    if (typeof outOn !== 'string' || !isDate(outOn) || !plantedOn || outOn < plantedOn) {
      delete p.outOn;
    }
  }
  for (const s of garden.nursery.seedlings ?? []) {
    if (typeof s.hardeningSince !== 'string' || !isDate(s.hardeningSince)) delete s.hardeningSince;
  }
  return garden;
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

/** The garden a first visit starts with. */
export async function fetchDefaultGarden(): Promise<Garden> {
  const response = await fetch(`${import.meta.env.BASE_URL}default.garden`);
  if (!response.ok) throw new Error(`No default garden: ${response.status}`);
  return deserializeGarden(await response.text());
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
      if (!file) return;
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
const KEPT_KEY = `${AUTOSAVE_KEY}-damaged`;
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

/** A collection that isn't saved yet. */
interface UnsavedCollection {
  collection: Cultivar[];
  /** What its key held when it was refused, or undefined if that couldn't be read. */
  over: string | null | undefined;
  /**
   * Whether the garden it came with isn't saved either. Until that one is, the last garden is what a
   * reload opens, and its own collection has to stay with it.
   */
  awaitsGarden: boolean;
}
let unsavedCollection: UnsavedCollection | null = null;

function storedCollection(): string | null | undefined {
  try {
    return localStorage.getItem(COLLECTION_KEY);
  } catch {
    return undefined;
  }
}

/** Saves a change to the open garden's collection, unless its garden has to be saved first. */
export function persistCollection(collection: Cultivar[]): void {
  if (unsavedCollection?.awaitsGarden) {
    unsavedCollection = { ...unsavedCollection, collection };
    return;
  }
  const over = storedCollection();
  const saved = save('collection', COLLECTION_KEY, () => JSON.stringify(collection));
  unsavedCollection = saved ? null : { collection, over, awaitsGarden: false };
}

/** Saves a garden that has replaced the open one, and its collection only once the garden is saved. */
export function saveReplacement(garden: Garden): void {
  unsavedCollection = {
    collection: garden.collection,
    over: storedCollection(),
    awaitsGarden: true,
  };
  autosave(garden);
}

/**
 * Tries again to save a collection that isn't saved, now that saving `garden` has been tried. A garden
 * just stored with that collection in it keeps it too, but only once the older one is gone from the
 * key, which a reload would prefer. What another tab has stored there since is left alone.
 */
function retryCollection(garden: Garden, gardenSaved: boolean): void {
  if (!unsavedCollection) return;
  if (unsavedCollection.awaitsGarden && !gardenSaved) {
    reportSave('collection', useSaveStatusStore.getState().unsaved.garden?.why ?? 'refused');
    return;
  }
  unsavedCollection.awaitsGarden = false;
  const { collection, over } = unsavedCollection;
  const inGarden = gardenSaved && garden.collection === collection;
  const stored = storedCollection();
  if (stored !== over) {
    // With nothing under the key, a reload takes the garden's.
    if (stored === null ? inGarden : stored === JSON.stringify(collection)) {
      unsavedCollection = null;
      reportSave('collection', 'saved');
    } else if (stored !== null) {
      reportSave('collection', 'superseded');
    }
    return;
  }
  if (!save('collection', COLLECTION_KEY, () => JSON.stringify(collection))) {
    if (!inGarden) return;
    try {
      localStorage.removeItem(COLLECTION_KEY);
    } catch {
      return;
    }
    reportSave('collection', 'saved');
  }
  unsavedCollection = null;
}

/** The collection saved in the browser, or null if there is none. */
export function loadPersistedCollection(): Cultivar[] | null {
  try {
    const stored = JSON.parse(localStorage.getItem(COLLECTION_KEY) ?? 'null');
    return Array.isArray(stored) ? hydrateCollection(stored) : null;
  } catch {
    return null;
  }
}

/** Stores `text`, and says whether it did: a browser may be full, or allow no storage. */
function write(key: string, text: string): boolean {
  try {
    localStorage.setItem(key, text);
    if (key === AUTOSAVE_KEY) seen = text;
    return true;
  } catch {
    return false;
  }
}

/** Stores the text `make` returns, and reports how that went. Never throws. */
function save(what: 'garden' | 'collection', key: string, make: () => string): boolean {
  let text: string;
  try {
    text = make();
  } catch (error) {
    // Once, not at every change until it is fixed.
    if (useSaveStatusStore.getState().unsaved[what]?.why !== 'fault') {
      console.error(`Couldn't write out the ${what}:`, error);
    }
    reportSave(what, 'fault');
    return false;
  }
  const saved = write(key, text);
  reportSave(what, saved ? 'saved' : 'refused');
  return saved;
}

/** The text this tab last read or wrote under the garden's key. Any other is from another tab. */
let seen: string | null = null;

/**
 * Gardens with nothing in them to save: just as the browser held them, but for what loading changes.
 * Written back, one would go to other tabs as a change, and could take the place of a real one.
 */
const asStored = new WeakSet<Garden>();

export function markStored(garden: Garden): void {
  asStored.add(garden);
}

/** Marks `next` too if `garden` is as stored, for a change to it that every load makes. */
export function carryStored(garden: Garden, next: Garden): void {
  // A collection that couldn't be stored has to be saved with its garden.
  if (asStored.has(garden) && !unsavedCollection) markStored(next);
}

/** The built-in garden that a first visit opens with, while it waits for the default one. */
let standIn: Garden | null = null;

/**
 * Has `garden` never stored as it is. A garden in storage is what says a visit isn't the first, so
 * the default garden would not be fetched again. Any change makes a new garden, which is saved.
 */
export function markStandIn(garden: Garden): void {
  standIn = garden;
}

/**
 * The text of a stored garden that isn't the open one, while it is only under the garden's own key:
 * one that couldn't be read, or another tab's.
 */
let unkept: string | null = null;

/** Saves the garden in the browser, and reports whether that worked. Never throws. */
export function autosave(garden: Garden): void {
  if (garden === standIn) return;
  const text = autosaved();
  // Unless what was stored is gone, as when the gardener has removed it.
  if (text !== null && asStored.has(garden)) return;
  // Another tab has saved since, and this one has a change of its own before hearing of it.
  if (text !== null && text !== seen)
    setAside(
      text,
      stateOf(text, () => {}),
    );
  if (unkept !== null) {
    const key = keepUnreadable(unkept);
    if (key !== null) {
      unkept = null;
      useSaveStatusStore.setState(({ unreadable }) => ({
        unreadable: unreadable.map((u) => (u.key === AUTOSAVE_KEY ? { ...u, key } : u)),
      }));
    }
  }
  let saved = false;
  // While that text has no other copy, nothing is saved over it.
  if (unkept !== null) reportSave('garden', 'refused');
  else saved = save('garden', AUTOSAVE_KEY, () => serializeGarden(garden));
  retryCollection(garden, saved);
}

/** The keys of the unreadable gardens set aside so far. Throws where the browser allows no storage. */
function keptKeys(): string[] {
  const suffix = /^(-\d+)?$/;
  return Object.keys(localStorage).filter(
    (key) => key.startsWith(KEPT_KEY) && suffix.test(key.slice(KEPT_KEY.length)),
  );
}

/** Stores `text` under a key of its own, unless it has one. The key, or null if it wasn't stored. */
function keepUnreadable(text: string): string | null {
  try {
    const kept = keptKeys();
    const same = kept.find((key) => localStorage.getItem(key) === text);
    if (same) return same;
    let key = KEPT_KEY;
    for (let n = 2; kept.includes(key); n++) key = `${KEPT_KEY}-${n}`;
    return write(key, text) ? key : null;
  } catch {
    return null;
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

/** Throws if a garden can't be used, though its file could be read. */
type Check = (garden: Garden) => unknown;

const stateAfter = (error: unknown) => (error instanceof NewerGardenError ? 'newer' : 'damaged');

function stateOf(text: string, check: Check): Unreadable['state'] {
  try {
    check(deserializeGarden(text));
    return 'readable';
  } catch (error) {
    return stateAfter(error);
  }
}

/**
 * Hands the garden saved in the browser to `open`, and says whether there was one it could open. One
 * that can't be read, or that `open` throws at, is reported, and its text is kept before another
 * garden is saved over it.
 */
export function loadAutosave(open: Check): boolean {
  const text = autosaved();
  if (!text) return false;
  seen = text;
  try {
    open(deserializeGarden(text));
    return true;
  } catch (error) {
    const key = keepUnreadable(text);
    if (key === null) unkept = text;
    reportUnreadable({ what: 'garden', key: key ?? AUTOSAVE_KEY, text, state: stateAfter(error) });
    return false;
  }
}

/**
 * Opens the garden another tab has saved since this one last looked, if there is one. `usable` readies
 * a garden or throws, and `open` returns the garden as it is once open.
 *
 * If this tab's garden is unsaved, or theirs can't be read, the open garden stays. Theirs is reported,
 * and is kept before this tab saves over it.
 */
export function followAutosave(usable: (garden: Garden) => Garden, open: typeof usable): void {
  const text = autosaved();
  if (text === null || text === seen) return;
  let theirs: Garden | null = null;
  let state: Unreadable['state'] = 'readable';
  try {
    theirs = usable(deserializeGarden(text));
  } catch (error) {
    state = stateAfter(error);
  }
  if (theirs && !useSaveStatusStore.getState().unsaved.garden && keepOurs()) {
    seen = text;
    unkept = null;
    useSaveStatusStore.getState().dismissUnreadable(AUTOSAVE_KEY);
    markStored(open(theirs));
    return;
  }
  setAside(text, state);
}

/** Has another tab's garden kept, once there is something to save over it. */
function setAside(text: string, state: Unreadable['state']): void {
  seen = text;
  unkept = text;
  reportUnreadable({ what: 'garden', key: AUTOSAVE_KEY, text, state });
}

/**
 * Keeps this tab's last garden under a key of its own, with the collection that another tab saved a
 * different one over. Says whether nothing here is left unsaved.
 */
function keepOurs(): boolean {
  if (!unsavedCollection) return true;
  // The garden holds the collection, but only if it was saved and is still what was last seen stored.
  const ours = unkept === null && !useSaveStatusStore.getState().unsaved.garden;
  if (seen === null || !ours) return false;
  const key = keepUnreadable(seen);
  if (key === null) return false;
  reportUnreadable({ what: 'garden', key, text: seen, state: 'readable' });
  unsavedCollection = null;
  reportSave('collection', 'saved');
  return true;
}

/** Reports the gardens set aside on this and earlier visits, so they can be downloaded or removed. */
export function reportKeptGardens(check: Check): void {
  try {
    for (const key of keptKeys()) {
      const text = localStorage.getItem(key);
      if (text !== null) {
        reportUnreadable({ what: 'garden', key, text, state: stateOf(text, check) });
      }
    }
  } catch {
    // No storage, so none were kept.
  }
}

/** Whether a record can be offered for removal: not what is in use, a readable plan or the saved garden. */
export function canRemove({ what, key, state }: Unreadable): boolean {
  return state !== 'readable' || (what === 'garden' && key !== AUTOSAVE_KEY);
}

/** Deletes a garden set aside, as `removeUnreadable` does. */
export function removeKeptGarden(item: Unreadable, check: Check): void {
  const removed = canRemove(item) && removeUnreadable(item, (text) => stateOf(text, check));
  // If not, another tab may have saved a garden there, which is now the one to keep a copy of.
  if (item.key === AUTOSAVE_KEY) unkept = removed ? null : (autosaved() ?? unkept);
}
