import type { Plan } from '@eric/planner';
import { create } from 'zustand';
import { todayIso } from '../components/schedule/calendar/calendarLayout';
import {
  asPlantedOut,
  assignSlots,
  freePositions,
  layoutSlots,
  planOut,
  plantableParents,
} from '../model/bedSpace';
import { addToCollection, keepPlantedCustoms } from '../model/collection';
import type { Cultivar } from '../model/cultivars';
import { setCustomCultivars } from '../model/cultivars';
import { groundTimes, outDateFor } from '../model/groundTime';
import type { NurseryState, Seedling, Tray } from '../model/nursery';
import {
  cellsToPasteIn,
  createSeedling,
  emptyNurseryState,
  getCell,
  setCell,
  withoutSeedlings,
} from '../model/nursery';
import type { Blueprint, Garden, LayerId, Planting, Structure, Zone } from '../model/types';
import {
  createGarden,
  createPlanting,
  createStructure,
  createZone,
  DEFAULT_WALL_THICKNESS_FT,
  generateId,
  numberedLabel,
  objectLabels,
  structureTypeLabel,
} from '../model/types';
import {
  gardenToScene,
  gardenToSerializedScene,
  sceneToGarden,
  splitBase,
} from '../scene/gardenConverters';
import type {
  GardenBase,
  GardenNodeData,
  GardenPose,
  GardenScene,
  GardenSerializedScene,
} from '../scene/gardenScene';
import { createGardenScene } from '../scene/gardenScene';
import {
  createNurseryScene,
  type NurseryBase,
  type NurseryScene,
  nurseryToScene,
  sceneToNursery,
  splitNurseryBase,
} from '../scene/nurseryScene';
import { reconcileNurseryScene } from '../scene/reconcileNurseryScene';
import { reconcileScene, sameFields } from '../scene/reconcileScene';
import { loadAutosave, markStored, persistCollection, reportKeptGardens } from '../utils/file';
import { openNurseryView } from '../utils/openNurseryView';
import { groundViewOf, placeFor, revealPlants, timeOfNew } from './gardenGround';
import { createHistoryStack } from './history';
import { currentPlan } from './planStore';
import { type AppMode, useUiStore } from './uiStore';
import { finishChanges } from './unfinishedChanges';

interface SowOptions {
  /** Overwrite cells already sown. */
  replace?: boolean;
  /** The plan entry to link to, saved as given. */
  planEntryId?: string;
}

interface FillOptions extends SowOptions {
  /** The id of a seedling that the new ones take the place of. */
  insteadOf?: string;
}

/** What makes a structure or a zone, but for its label, which the store gives it. */
type NewObject<Create extends (opts: never) => unknown> = Omit<Parameters<Create>[0], 'label'>;

interface GardenStore {
  garden: Garden;
  /**
   * The live kit Scene that is the spatial store of record. Identity is stable
   * for the store lifetime — loadGarden/reset/undo/redo restore it IN PLACE via
   * scene.loadState (Phase 4), never recreating it — so a component (e.g.
   * <SceneCanvas scene={…}>) can safely capture this reference once.
   */
  getScene: () => GardenScene;
  /**
   * The live NurseryScene that is the spatial store of record for the nursery
   * (trays + in-tray seedlings). Identity is stable for the store lifetime —
   * loadGarden/reset/undo restore it IN PLACE via reconcileNurseryScene, never
   * recreating it — so a mounted <NurseryCanvas scene={…}> can capture it once.
   */
  getNurseryScene: () => NurseryScene;
  updateGarden: (
    updates: Partial<
      Pick<
        Garden,
        'name' | 'widthFt' | 'lengthFt' | 'gridCellSizeFt' | 'displayUnit' | 'groundColor'
      >
    >,
  ) => void;
  loadGarden: (garden: Garden) => void;
  /**
   * Facade-routed no-history write for transient/gesture mutations and bulk
   * ops that own their own checkpoint. Rebuilds the scene so the change
   * actually persists (unlike a raw setState({garden}), which the facade would
   * overwrite).
   */
  applyGardenPatch: (updates: Partial<Garden>) => void;
  setCollection: (collection: Cultivar[]) => void;
  reset: () => void;
  setBlueprint: (blueprint: Blueprint | null) => void;
  addStructure: (opts: {
    type: string;
    x: number;
    y: number;
    width: number;
    length: number;
  }) => void;
  /**
   * Add structures and zones in one undo step, each named by its number, and return their ids. They go
   * where they are put, over others or not. Those on a locked layer are left out.
   */
  addObjects: (objects: {
    structures?: NewObject<typeof createStructure>[];
    zones?: NewObject<typeof createZone>[];
  }) => string[];
  updateStructure: (id: string, updates: Partial<Omit<Structure, 'id' | 'type'>>) => void;
  commitStructureUpdate: (id: string, updates: Partial<Omit<Structure, 'id' | 'type'>>) => void;
  removeStructure: (id: string) => void;
  addZone: (opts: {
    x: number;
    y: number;
    width: number;
    length: number;
    color?: string;
    pattern?: string | null;
  }) => void;
  updateZone: (id: string, updates: Partial<Omit<Zone, 'id'>>) => void;
  commitZoneUpdate: (id: string, updates: Partial<Omit<Zone, 'id'>>) => void;
  removeZone: (id: string) => void;
  /** Plan a plant at the nearest place for it, as `placeNear` has it. */
  addPlanting: (opts: {
    parentId: string;
    x: number;
    y: number;
    cultivarId: string;
    planEntryId?: string;
  }) => void;
  /** The same for a plant made elsewhere, as in a paste, with no undo step of its own. */
  insertPlanting: (planting: Planting) => void;
  /**
   * Plan up to `count` of a crop in the free places of a bed, in one undo step. Returns how many,
   * which is as many of the count as `freePositions` finds.
   */
  placeMany: (parentId: string, cultivarId: string, count: number, planEntryId?: string) => number;
  updatePlanting: (
    id: string,
    updates: Partial<Omit<Planting, 'id'>>,
    opts?: { skipRearrange?: boolean },
  ) => void;
  commitPlantingUpdate: (id: string, updates: Partial<Omit<Planting, 'id'>>) => void;
  removePlanting: (id: string) => void;
  /**
   * Link plantings and seedlings to a plan entry, in one undo step. Does nothing when there are
   * plantings among them and their layer is locked.
   */
  linkPlants: (ids: string[], planEntryId: string) => void;
  /**
   * Set the day plantings were planted, or with null, make them planned again. One undo step. One
   * planted now takes the day out of the ground that is set on its plan entry, if that is later.
   */
  markPlanted: (plantingIds: string[], date: string | null) => void;
  /**
   * Set the day planted plants came out of the ground, or are to, or with null, leave it to the
   * estimate. Skips those planted after it. One undo step.
   */
  markOut: (plantingIds: string[], date: string | null) => void;
  /** Set the day seedlings began hardening off, or with null, say they haven't. One undo step. */
  markHardening: (seedlingIds: string[], date: string | null) => void;
  /**
   * Move seedlings from their trays into a bed, planted on `today`, in one undo step. Moves those
   * that `planOut` finds a place for, and leaves the rest. Returns the ids of the plantings.
   */
  plantOut: (seedlingIds: string[], parentId: string, plan: Plan | null, today: string) => string[];
  addTray: (tray: Tray) => void;
  /**
   * Add the tray that the tray view opens with when there is none. It makes no undo step, and joins
   * those with no tray, so undoing or redoing something else doesn't take it away.
   */
  addTraySilent: (tray: Tray) => void;
  removeTray: (trayId: string) => void;
  renameTray: (trayId: string, label: string) => void;
  reorderTrays: (fromIndex: number, toIndex: number) => void;
  sowCell: (
    trayId: string,
    row: number,
    col: number,
    cultivarId: string,
    opts?: SowOptions,
  ) => void;
  /** Sow up to `count` empty cells, a row at a time, in one undo step. Returns how many. */
  sowMany: (trayId: string, cultivarId: string, count: number, planEntryId?: string) => number;
  /**
   * Put seedlings in a tray's empty cells, as `cellsToPasteIn` has it, in one undo step, and return
   * the new ones: the first of them, where not all fit. One that is still in a tray is sown anew, and
   * one that isn't, as after a cut, keeps its label and hardening off.
   */
  pasteSeedlings: (trayId: string, seedlings: Seedling[]) => Seedling[];
  clearCell: (trayId: string, row: number, col: number) => void;
  moveSeedling: (
    trayId: string,
    fromRow: number,
    fromCol: number,
    toRow: number,
    toCol: number,
  ) => void;
  moveSeedlingGroup: (
    trayId: string,
    moves: Array<{ seedlingId: string; toRow: number; toCol: number }>,
  ) => void;
  /**
   * Move seedlings across trays in a single undoable batch. Each move names
   * a `seedlingId`, its source tray, destination tray, and destination
   * (toRow,toCol). Within-tray entries (`fromTrayId === toTrayId`) work too
   * — they're applied alongside cross-tray moves so a mixed batch is a single
   *  undo step.
   *
   * Conflict policy: cross-tray moves require their target cell in the
   * destination tray to be empty (or occupied only by another moving
   * seedling). If any cross-tray target collides with a non-moving seedling,
   * the entire batch is rejected (no partial application). Bumping is
   * intra-tray-only — cross-tray drops do not displace existing seedlings.
   */
  moveSeedlingsAcrossTrays: (
    moves: Array<{
      seedlingId: string;
      fromTrayId: string;
      toTrayId: string;
      toRow: number;
      toCol: number;
    }>,
  ) => void;
  fillTray: (trayId: string, cultivarId: string, opts?: FillOptions) => void;
  fillRow: (trayId: string, row: number, cultivarId: string, opts?: FillOptions) => void;
  fillColumn: (trayId: string, col: number, cultivarId: string, opts?: FillOptions) => void;
  /** Record an undo step before a change made with `applyGardenPatch` or the `update` actions. */
  checkpoint: () => void;
  /**
   * Make a change part of the undo step `step`, if that is still the last one, and otherwise a step of
   * its own. Returns the step it is in, to continue with the next change, or null if it made none.
   */
  continueStep: (step: object | null, change: () => void) => object | null;
  /**
   * Take back the last change to the garden or the trays, in the view it was made in. Its tray
   * becomes the current one, and plants it changes in a bed come into sight.
   */
  undo: () => void;
  /** Repeat the last change taken back, in the view it was made in. */
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
}

/** The garden to start from: a few beds and paths, and an empty collection. */
export function defaultGarden(): Garden {
  const garden = createGarden({ name: 'My Garden', widthFt: 20, lengthFt: 20 });
  const pathGroupId = generateId();
  garden.structures = [
    createStructure({ type: 'path', x: 5, y: 0, width: 3, length: 20, groupId: pathGroupId }),
    createStructure({ type: 'path', x: 12, y: 0, width: 3, length: 20, groupId: pathGroupId }),
    createStructure({ type: 'path', x: 0, y: 8.5, width: 20, length: 3, groupId: pathGroupId }),
    ...[
      [1, 1],
      [8, 1],
      [15, 1],
      [1, 11.5],
      [8, 11.5],
      [15, 11.5],
    ].map(([x, y], i) =>
      createStructure({
        type: 'raised-bed',
        label: `Raised Bed ${i + 1}`,
        x,
        y,
        width: 4,
        length: 7.5,
      }),
    ),
  ];
  return garden;
}

/** Empty garden for tests. */
export function blankGarden(): Garden {
  return createGarden({ name: 'My Garden', widthFt: 20, lengthFt: 20 });
}

/** Older saves gave every bed of a type the same bare label; number them so they can be told apart. */
function numberSharedDefaultLabels(garden: Garden): void {
  const objs = [...garden.structures, ...garden.zones];
  const bases = new Set(garden.structures.map((s) => structureTypeLabel(s.type)).concat('Zone'));
  for (const base of bases) {
    const bare = objs.filter((o) => o.label === base);
    if (bare.length < 2) continue;
    for (const o of bare) o.label = '';
    for (const o of bare)
      o.label = numberedLabel(
        base,
        objs.map((x) => x.label),
      );
  }
}

/**
 * Apply backfills for fields that may be missing from older serialized
 * gardens. Mutates and returns the garden. Shared by sync init (from
 * localStorage) and `loadGarden` (from disk / network).
 */
function backfillGarden(garden: Garden): Garden {
  for (const s of garden.structures) {
    if (s.wallThicknessFt == null) {
      s.wallThicknessFt = DEFAULT_WALL_THICKNESS_FT[s.type] ?? 0;
    }
    if (s.groupId === undefined) {
      s.groupId = null;
    }
    if (s.clipChildren === undefined) {
      s.clipChildren = true;
    }
    // Older saves used the raw type id as the default label.
    if (s.label === s.type) s.label = structureTypeLabel(s.type);
  }
  for (const z of garden.zones) {
    if (z.label === 'zone') z.label = 'Zone';
  }
  numberSharedDefaultLabels(garden);
  // Migrate legacy `seedStarting` field (pre-Nursery-rename save format).
  const legacy = garden as unknown as { seedStarting?: NurseryState };
  if (legacy.seedStarting && !garden.nursery) {
    garden.nursery = legacy.seedStarting;
    delete legacy.seedStarting;
  }
  if (!garden.nursery) garden.nursery = emptyNurseryState();
  // Normalize a partial nursery (e.g. a fixture with `{ trays: [] }` and no
  // `seedlings`): the scene-backing split/convert helpers assume both arrays.
  if (!garden.nursery.trays) garden.nursery.trays = [];
  if (!garden.nursery.seedlings) garden.nursery.seedlings = [];
  if (!garden.collection) garden.collection = [];
  return garden;
}

/**
 * The garden with its backfills. Throws if its scenes can't be built, which reading its file doesn't
 * find out.
 */
export function usableGarden(garden: Garden): Garden {
  const next = backfillGarden(garden);
  sceneToGarden(createGardenScene(gardenToScene(next)), splitBase(next));
  sceneToNursery(createNurseryScene(nurseryToScene(next.nursery)), splitNurseryBase(next.nursery));
  return next;
}

function isLocked(layer: LayerId): boolean {
  return useUiStore.getState().layerLocked[layer];
}

/**
 * Filter a list of selected ids down to those that still exist in the given
 * garden. Used where one replaces another, as in undo/redo, so selection never references deleted objects.
 */
export function scrubSelection(ids: string[], garden: Garden): string[] {
  if (ids.length === 0) return ids;
  const live = new Set<string>();
  for (const s of garden.structures) live.add(s.id);
  for (const z of garden.zones) live.add(z.id);
  for (const p of garden.plantings) live.add(p.id);
  for (const sd of garden.nursery?.seedlings ?? []) live.add(sd.id);
  return ids.filter((id) => live.has(id));
}

// --- Scene-backed garden facade (Task B1) ---
//
// gardenStore's public `garden` is composed from a weasel Scene (spatial nodes:
// structures/zones/plantings) plus a non-spatial `base` (everything else). The
// hundreds of `useGardenStore(s => s.garden.…)` readers see an unchanged Garden.
//
// patch() (and thus commitGarden/commitNursery/applyGardenPatch) routes spatial
// changes through fine-grained in-place reconcileScene ops (Phase 3 / seam #2)
// — the Scene instance is never recreated on a normal mutation. Undo, redo,
// loadGarden, and reset refill both scenes in place via fillScenes.

const SPATIAL_KEYS = ['structures', 'zones', 'plantings'] as const;

/** The garden and trays before a change, or for redo, after it. */
interface UndoStep {
  scene: GardenSerializedScene;
  base: GardenBase;
  nursery: NurseryState;
  /** Where the change was made. */
  view: AppMode;
  /** The current tray at the time, to go back to when the change's own tray is gone. */
  trayId: string | null;
}

const history = createHistoryStack<UndoStep>();

/**
 * The tray that shows a change from one nursery to another: one the change was in, or any when it was
 * in none that is left. The current tray comes first, then `openThen`, then the first there is.
 */
function trayToShow(
  from: NurseryState,
  to: NurseryState,
  current: string | null,
  openThen: string | null,
): string | null {
  const seedlingWas = new Map(from.seedlings.map((s) => [s.id, s]));
  const trayWas = new Map(from.trays.map((t) => [t.id, t]));
  const replanted = new Set(
    to.seedlings.filter((s) => !sameFields(seedlingWas.get(s.id), s)).map((s) => s.trayId),
  );
  const ids = to.trays.map((t) => t.id);
  const changed = to.trays
    .filter((t) => replanted.has(t.id) || !sameFields(trayWas.get(t.id), t))
    .map((t) => t.id);
  const shown = changed.length > 0 ? changed : ids;
  return [current, openThen].find((id) => id !== null && shown.includes(id)) ?? shown[0] ?? null;
}

/** The plants that one garden has otherwise than another, but for those whose bed it has otherwise too. */
function changedPlants(from: Garden, to: Garden): string[] {
  const changedIn = <T extends { id: string }>(was: T[], is: T[]) => {
    const old = new Map(was.map((item) => [item.id, item]));
    return is.filter((item) => !sameFields(old.get(item.id), item));
  };
  const beds = new Set(
    [...changedIn(from.structures, to.structures), ...changedIn(from.zones, to.zones)].map(
      (bed) => bed.id,
    ),
  );
  return changedIn(from.plantings, to.plantings)
    .filter((p) => !beds.has(p.parentId))
    .map((p) => p.id);
}

let scene: GardenScene = createGardenScene([]);
let base: GardenBase = splitBase(blankGarden());
// RESERVED/UNUSED under SP1 (Option B uses snapshot-stack undo, no override layer). Kept inert;
// the cache-key + clear() calls are no-ops. A future scene-ops migration may repurpose it.
const overrides = new Map<string, { pose?: Partial<GardenPose>; data?: Partial<GardenNodeData> }>();

// The nursery is scene-backed by its own NurseryScene (parallel to `scene`).
// `garden.nursery` is composed from it + the non-spatial nurseryBase.
let nurseryScene: NurseryScene = createNurseryScene([]);
let nurseryBase: NurseryBase = { transplanted: [] };

let composedNursery: NurseryState | null = null;
let composedNurseryVersion = -1;
let composedNurseryBase: NurseryBase | null = null;

let composed: Garden | null = null;
let composedVersion = -1;
let composedBase: GardenBase | null = null;
let composedNurseryRef: NurseryState | null = null;
let overridesDirty = false;

// Identity under SP1 — no live override layer (see overrides above).
function applyOverrides<T>(g: T): T {
  if (overrides.size === 0) return g;
  return g; // Task C3
}

/** Compose the nursery facade from the live NurseryScene + non-spatial base. */
function composeNursery(): NurseryState {
  const v = nurseryScene.getVersion();
  if (composedNursery && composedNurseryVersion === v && composedNurseryBase === nurseryBase)
    return composedNursery;
  composedNursery = sceneToNursery(nurseryScene, nurseryBase);
  composedNurseryVersion = v;
  composedNurseryBase = nurseryBase;
  return composedNursery;
}

/** Reset the composed-nursery memo so the next composeNursery() recomputes. */
function invalidateComposedNursery() {
  composedNursery = null;
  composedNurseryVersion = -1;
  composedNurseryBase = null;
}

function composeGarden(): Garden {
  const v = scene.getVersion();
  if (
    composed &&
    composedVersion === v &&
    composedBase === base &&
    composedNurseryRef === composeNursery() &&
    !overridesDirty
  )
    return composed;
  composed = { ...applyOverrides(sceneToGarden(scene, base)), nursery: composeNursery() };
  composedVersion = v;
  composedBase = base;
  composedNurseryRef = composed.nursery;
  overridesDirty = false;
  return composed;
}

/** Reset the composed-garden memo so the next composeGarden() recomputes. */
function invalidateComposed() {
  composed = null;
  composedVersion = -1;
  composedBase = null;
  composedNurseryRef = null;
}

/**
 * Swap the non-spatial base. Its custom cultivars become the ones `getCultivar` knows, so this comes
 * before anything that sizes or draws plants.
 */
function setBase(next: GardenBase) {
  base = next;
  setCustomCultivars(next.collection ?? []);
  invalidateComposed();
}

export const useGardenStore = create<GardenStore>((set, get) => {
  /** (Re)subscribe to the current scene so any scene change refreshes the snapshot. */
  function subscribeScene() {
    scene.subscribe(() => {
      set({ garden: composeGarden() });
    });
    nurseryScene.subscribe(() => {
      set({ garden: composeGarden() });
    });
  }

  /**
   * Replace the whole garden from a full Garden snapshot — used by
   * loadGarden/reset. Restores the spatial scene IN PLACE via loadState (the
   * existing instance is preserved, so a mounted SceneCanvas keeps its ref) and
   * swaps the non-spatial base wholesale, and rebuilds the nursery scene/base
   * IN PLACE (reconcile, not recreate) so a mounted NurseryCanvas keeps its ref.
   * Undo starts afresh. If any of it throws, the open garden is put back whole.
   */
  function adoptGarden(next: Garden) {
    finishChanges();
    const open = currentStep();
    try {
      setBase(splitBase(next));
      // After the base, whose custom cultivars size the plants.
      fillScenes(gardenToSerializedScene(next), next.nursery);
    } catch (error) {
      setBase(open.base);
      fillScenes(open.scene, open.nursery);
      throw error;
    }
    history.clear();
  }

  /** Replace what is in the live scenes, beside a base already set. */
  function fillScenes(spatial: GardenSerializedScene, nursery: NurseryState) {
    nurseryBase = splitNurseryBase(nursery);
    scene.loadState(spatial);
    reconcileNurseryScene(nurseryScene, nursery);
    invalidateComposed();
    invalidateComposedNursery();
    set({ garden: composeGarden() });
  }

  /** The garden and trays as they are, and where the gardener is. */
  function currentStep(): UndoStep {
    const { appMode, currentTrayId } = useUiStore.getState();
    return {
      scene: scene.toJSON(),
      base,
      nursery: composeNursery(),
      view: appMode,
      trayId: currentTrayId,
    };
  }

  /**
   * Put the garden and trays back as they were at a step, IN PLACE. The collection stays as it is,
   * except for bringing back a custom cultivar that a restored plant uses.
   */
  function restoreStep(step: UndoStep) {
    const { collection } = base;
    const theirs = step.base.collection;
    // Before the scenes, whose plants they size.
    setBase({ ...step.base, collection: addToCollection(collection, theirs) });
    fillScenes(step.scene, step.nursery);
    const planted = keepPlantedCustoms([], { ...composeGarden(), collection: theirs });
    setBase({ ...step.base, collection: addToCollection(collection, planted) });
    set({ garden: composeGarden() });
  }

  /** Undo or redo one step, and show where. */
  function travel(way: 'undo' | 'redo') {
    finishChanges();
    const target = way === 'undo' ? history.nextUndo() : history.nextRedo();
    if (!target) return;
    const { view, nursery, trayId } = target.value;
    const ui = useUiStore.getState();
    const now = currentStep();
    const before = get().garden;
    // What is selected now goes with the change only if that is where the gardener is.
    const isThere =
      ui.appMode === view &&
      (view === 'garden' ||
        ui.currentTrayId === trayToShow(nursery, now.nursery, ui.currentTrayId, null));
    history[way]({ ...now, view }, isThere ? ui.selectedIds : target.selectedIds);
    restoreStep(target.value);
    // Before the selection, which changing the view or the tray clears.
    if (view === 'garden') {
      ui.setAppMode(view);
      revealPlants(get().garden, changedPlants(before, get().garden));
    } else {
      openNurseryView();
      ui.setCurrentTrayId(trayToShow(now.nursery, nursery, ui.currentTrayId, trayId));
    }
    const { garden } = get();
    ui.setSelection(
      scrubSelection(target.selectedIds, garden).filter(groundViewOf(garden).isShown),
    );
  }

  /**
   * Apply a partial update to the garden via fine-grained, in-place scene ops
   * (Phase 3 — seam #2). Base (non-spatial) keys mutate the `base` object;
   * spatial keys (structures/zones/plantings) are reconciled against the
   * existing Scene instance — the instance is never recreated here. The nursery
   * key is its own scene channel: it reconciles in place via
   * reconcileNurseryScene. Undo, redo, loadGarden, and reset go through
   * fillScenes instead.
   */
  function patch(updates: Partial<Garden>) {
    const baseUpdates: Record<string, unknown> = {};
    let hasBase = false;
    let hasSpatial = false;
    let hasNursery = false;
    for (const k of Object.keys(updates)) {
      if ((SPATIAL_KEYS as readonly string[]).includes(k)) {
        hasSpatial = true;
      } else if (k === 'nursery') {
        hasNursery = true;
      } else {
        baseUpdates[k] = (updates as Record<string, unknown>)[k];
        hasBase = true;
      }
    }
    if (hasBase) {
      setBase({ ...base, ...baseUpdates } as GardenBase);
      // A plant's size comes from its cultivar, which may have been one of these.
      if ('collection' in updates) hasSpatial = true;
    }
    if (hasNursery) {
      // Nursery is its own scene channel: split off the non-spatial part and
      // reconcile the rest into the live NurseryScene in place (the instance is
      // never recreated). The garden facade embeds the composed nursery, so it
      // must recompute too.
      const next = updates.nursery as NurseryState;
      nurseryBase = splitNurseryBase(next);
      invalidateComposedNursery();
      invalidateComposed();
      reconcileNurseryScene(nurseryScene, next);
    }
    if (hasSpatial) {
      // Reconcile against the composed target (composeGarden already reflects
      // any base change applied above); reconcile reads only spatial arrays.
      reconcileScene(scene, { ...composeGarden(), ...updates });
    }
    set({ garden: composeGarden() });
  }

  /** Whether changes belong to the last undo step, and so make none of their own. */
  let isContinuing = false;

  function checkpoint() {
    // Its "Undo" is for the last step only. Without this, a step that changes nothing would keep it.
    useUiStore.getState().setNotice(null);
    finishChanges();
    if (isContinuing) return;
    history.push(currentStep(), useUiStore.getState().selectedIds);
  }

  /** Change the garden, the trays, or both, in one undo step. */
  function commitBoth(updates: Partial<Garden>) {
    checkpoint();
    patch(updates);
  }

  function commitGarden(updates: Omit<Partial<Garden>, 'nursery'>) {
    commitBoth(updates);
  }

  function commitNursery(nursery: NurseryState) {
    commitBoth({ nursery });
  }

  /**
   * Fill a selection of cells with seedlings, up to `limit`, and return how many. When replace=true,
   * sown cells are overwritten.
   */
  function fillCells(
    trayId: string,
    cultivarId: string,
    opts: FillOptions | undefined,
    selector: (row: number, col: number) => boolean,
    limit = Number.POSITIVE_INFINITY,
  ): number {
    const { nursery } = get().garden;
    const tray = nursery.trays.find((t) => t.id === trayId);
    if (!tray) return 0;
    let updatedTray = tray;
    const newSeedlings: Seedling[] = [];
    const removedIds = new Set<string>();
    const old = nursery.seedlings.find((s) => s.id === opts?.insteadOf && s.trayId === trayId);
    if (old && old.row !== null && old.col !== null) {
      removedIds.add(old.id);
      updatedTray = setCell(tray, old.row, old.col, { state: 'empty', seedlingId: null });
    }
    for (let r = 0; r < tray.rows; r++) {
      for (let c = 0; c < tray.cols; c++) {
        if (newSeedlings.length >= limit || !selector(r, c)) continue;
        const slot = updatedTray.slots[r * tray.cols + c];
        if (slot.state === 'sown') {
          if (!opts?.replace) continue;
          if (slot.seedlingId) removedIds.add(slot.seedlingId);
        }
        const seedling = createSeedling({
          cultivarId,
          trayId,
          row: r,
          col: c,
          planEntryId: opts?.planEntryId,
        });
        newSeedlings.push(seedling);
        updatedTray = setCell(updatedTray, r, c, { state: 'sown', seedlingId: seedling.id });
      }
    }
    if (newSeedlings.length === 0) return 0;
    const remainingSeedlings = removedIds.size
      ? nursery.seedlings.filter((s) => !removedIds.has(s.id))
      : nursery.seedlings;
    commitNursery({
      ...nursery,
      trays: nursery.trays.map((t) => (t.id === trayId ? updatedTray : t)),
      seedlings: [...remainingSeedlings, ...newSeedlings],
    });
    return newSeedlings.length;
  }

  /** Map over a collection, replacing the item with matching id. */
  function mapCollection<T extends { id: string }>(
    items: T[],
    id: string,
    updates: Partial<Omit<T, 'id'>>,
  ): T[] {
    return items.map((item) => (item.id === id ? { ...item, ...updates } : item));
  }

  /**
   * Rearrange all plantings in a parent by snapping them to computed slots,
   * which plants that are never in the ground together can share.
   *
   * For `'cell-grid'` layouts this is a NO-OP — those plants keep their
   * explicit user-chosen positions. Row-major auto-snapping would destroy
   * the placement and pile everything in the top-left.
   */
  function rearrangePlantings(
    plantings: Planting[],
    parentId: string,
    parent: Structure | Zone,
    plan = currentPlan(),
    today = todayIso(),
  ): Planting[] {
    const slots = layoutSlots(parent);
    if (!slots) return plantings;

    const children = plantings.filter((p) => p.parentId === parentId);
    const others = plantings.filter((p) => p.parentId !== parentId);
    const { collection } = get().garden;
    const times = groundTimes({ plantings: children, collection }, plan, today);
    return [...others, ...assignSlots(children, slots, times)];
  }

  /** The garden's plants with one more, at the place for it nearest to where it says it is. */
  function withPlanting(planting: Planting): Planting[] {
    const { garden } = get();
    const { structures, zones } = garden;
    const plantings = [...garden.plantings, { ...planting, ...placeFor(garden, planting) }];
    const parent = [...structures, ...zones].find((p) => p.id === planting.parentId);
    return parent ? rearrangePlantings(plantings, parent.id, parent) : plantings;
  }

  /** Fill the module-scoped scenes and bases, which start out empty, from the first garden. */
  function bootstrap(first: Garden) {
    setBase(splitBase(first));
    nurseryBase = splitNurseryBase(first.nursery);
    scene = createGardenScene(gardenToScene(first));
    nurseryScene = createNurseryScene(nurseryToScene(first.nursery));
    invalidateComposed();
    invalidateComposedNursery();
    composeGarden();
  }

  // Synchronous, so that the very first render shows the garden saved in the
  // browser. The default stands in for first-time visitors, where there is no
  // window, and where the saved garden can't be read or its scenes can't be
  // built. App.tsx separately fetches `default.garden` on a first visit.
  const opened =
    typeof window !== 'undefined' && loadAutosave((saved) => bootstrap(backfillGarden(saved)));
  if (!opened) bootstrap(defaultGarden());
  if (typeof window !== 'undefined') reportKeptGardens(usableGarden);
  subscribeScene();
  if (opened) markStored(composeGarden());

  return {
    garden: composeGarden(),

    getScene: () => scene,

    getNurseryScene: () => nurseryScene,

    loadGarden: (garden) => {
      // Before anything is replaced: one that can't be used must leave the open garden whole.
      adoptGarden(usableGarden(garden));
    },

    reset: () => adoptGarden(defaultGarden()),

    updateGarden: (updates) => {
      commitGarden(updates);
    },

    applyGardenPatch: (updates) => {
      patch(updates);
    },

    setCollection: (collection) => {
      // Collection edits are catalog-level, not garden-state — keep them out
      // of the undo stack so undo only rewinds garden changes.
      patch({ collection });
      persistCollection(collection);
    },

    setBlueprint: (blueprint) => {
      commitGarden({ blueprint });
    },

    // --- Structures ---

    addStructure: (opts) => {
      get().addObjects({ structures: [opts] });
    },

    addObjects: ({ structures = [], zones = [] }) => {
      const { garden } = get();
      const labels = objectLabels(garden);
      const numbered = <T>(base: string, make: (label: string) => T): T => {
        const label = numberedLabel(base, labels);
        labels.push(label);
        return make(label);
      };
      const beds = (isLocked('structures') ? [] : structures).map((opts) =>
        numbered(structureTypeLabel(opts.type), (label) => createStructure({ ...opts, label })),
      );
      const areas = (isLocked('zones') ? [] : zones).map((opts) =>
        numbered('Zone', (label) => createZone({ ...opts, label })),
      );
      const updates: Partial<Garden> = {};
      if (beds.length > 0) updates.structures = [...garden.structures, ...beds];
      if (areas.length > 0) updates.zones = [...garden.zones, ...areas];
      if (beds.length + areas.length > 0) commitGarden(updates);
      return [...beds, ...areas].map((o) => o.id);
    },

    updateStructure: (id, updates) => {
      if (isLocked('structures')) return;
      patch({ structures: mapCollection(get().garden.structures, id, updates) });
    },

    commitStructureUpdate: (id, updates) => {
      if (isLocked('structures')) return;
      const newStructures = mapCollection(get().garden.structures, id, updates);
      if ('layout' in updates) {
        const parent = newStructures.find((s) => s.id === id);
        if (parent) {
          const newPlantings = rearrangePlantings(get().garden.plantings, id, parent);
          commitGarden({ structures: newStructures, plantings: newPlantings });
          return;
        }
      }
      commitGarden({ structures: newStructures });
    },

    removeStructure: (id) => {
      if (isLocked('structures')) return;
      const { structures, plantings } = get().garden;
      commitGarden({
        structures: structures.filter((s) => s.id !== id),
        plantings: plantings.filter((p) => p.parentId !== id),
      });
    },

    // --- Zones ---

    addZone: (opts) => {
      get().addObjects({ zones: [opts] });
    },

    updateZone: (id, updates) => {
      if (isLocked('zones')) return;
      patch({ zones: mapCollection(get().garden.zones, id, updates) });
    },

    commitZoneUpdate: (id, updates) => {
      if (isLocked('zones')) return;
      const newZones = mapCollection(get().garden.zones, id, updates);
      if ('layout' in updates) {
        const parent = newZones.find((z) => z.id === id);
        if (parent) {
          const newPlantings = rearrangePlantings(get().garden.plantings, id, parent);
          commitGarden({ zones: newZones, plantings: newPlantings });
          return;
        }
      }
      commitGarden({ zones: newZones });
    },

    removeZone: (id) => {
      if (isLocked('zones')) return;
      const { zones, plantings } = get().garden;
      commitGarden({
        zones: zones.filter((z) => z.id !== id),
        plantings: plantings.filter((p) => p.parentId !== id),
      });
    },

    // --- Plantings ---

    addPlanting: (opts) => {
      if (isLocked('plantings')) return;
      commitGarden({ plantings: withPlanting(createPlanting(opts)) });
    },

    insertPlanting: (planting) => {
      patch({ plantings: withPlanting(planting) });
    },

    placeMany: (parentId, cultivarId, count, planEntryId) => {
      if (isLocked('plantings')) return 0;
      const { garden } = get();
      const { plantings } = garden;
      const parent = plantableParents(garden).find((p) => p.id === parentId);
      if (!parent) return 0;
      const spots = freePositions(parent, plantings, cultivarId, Math.max(0, count), {
        of: groundViewOf(garden).times,
        own: timeOfNew(garden, { cultivarId, planEntryId }),
      });
      const added = spots.map((at) => createPlanting({ parentId, cultivarId, planEntryId, ...at }));
      if (added.length === 0) return 0;
      commitGarden({ plantings: rearrangePlantings([...plantings, ...added], parentId, parent) });
      return added.length;
    },

    updatePlanting: (id, updates, opts) => {
      if (isLocked('plantings')) return;
      let newPlantings = mapCollection(get().garden.plantings, id, updates);
      if ('parentId' in updates && !opts?.skipRearrange) {
        const { structures, zones } = get().garden;
        const planting = get().garden.plantings.find((p) => p.id === id);
        // Rearrange target parent
        const targetParent =
          structures.find((s) => s.id === updates.parentId) ??
          zones.find((z) => z.id === updates.parentId);
        if (targetParent) {
          newPlantings = rearrangePlantings(newPlantings, updates.parentId!, targetParent);
        }
        // Rearrange source parent if different
        if (planting && planting.parentId !== updates.parentId) {
          const srcParent =
            structures.find((s) => s.id === planting.parentId) ??
            zones.find((z) => z.id === planting.parentId);
          if (srcParent) {
            newPlantings = rearrangePlantings(newPlantings, planting.parentId, srcParent);
          }
        }
      }
      patch({ plantings: newPlantings });
    },

    commitPlantingUpdate: (id, updates) => {
      if (isLocked('plantings')) return;
      let newPlantings = mapCollection(get().garden.plantings, id, updates);
      if ('parentId' in updates) {
        const { structures, zones } = get().garden;
        const planting = get().garden.plantings.find((p) => p.id === id);
        const targetParent =
          structures.find((s) => s.id === updates.parentId) ??
          zones.find((z) => z.id === updates.parentId);
        if (targetParent) {
          newPlantings = rearrangePlantings(newPlantings, updates.parentId!, targetParent);
        }
        if (planting && planting.parentId !== updates.parentId) {
          const srcParent =
            structures.find((s) => s.id === planting.parentId) ??
            zones.find((z) => z.id === planting.parentId);
          if (srcParent) {
            newPlantings = rearrangePlantings(newPlantings, planting.parentId, srcParent);
          }
        }
      }
      commitGarden({ plantings: newPlantings });
    },

    removePlanting: (id) => {
      if (isLocked('plantings')) return;
      commitGarden({ plantings: get().garden.plantings.filter((p) => p.id !== id) });
    },

    linkPlants: (ids, planEntryId) => {
      const { plantings, nursery } = get().garden;
      const wanted = new Set(ids);
      if (isLocked('plantings') && plantings.some((p) => wanted.has(p.id))) return;
      const toLink = (plant: Planting | Seedling) =>
        wanted.has(plant.id) && plant.planEntryId !== planEntryId;
      const updates: Partial<Garden> = {};
      if (plantings.some(toLink)) {
        updates.plantings = plantings.map((p) => (toLink(p) ? { ...p, planEntryId } : p));
      }
      if (nursery.seedlings.some(toLink)) {
        const seedlings = nursery.seedlings.map((s) => (toLink(s) ? { ...s, planEntryId } : s));
        updates.nursery = { ...nursery, seedlings };
      }
      if (updates.plantings || updates.nursery) commitBoth(updates);
    },

    markPlanted: (plantingIds, date) => {
      if (isLocked('plantings')) return;
      const { plantings } = get().garden;
      const wanted = new Set(plantingIds);
      const plantedOn = date ?? undefined;
      const toMark = (p: Planting) => wanted.has(p.id) && p.plantedOn !== plantedOn;
      if (!plantings.some(toMark)) return;
      const plan = currentPlan();
      const outOn = (p: Planting) => {
        if (!plantedOn) return undefined;
        if (!p.plantedOn) return outDateFor(p, plan, plantedOn);
        return p.outOn && p.outOn >= plantedOn ? p.outOn : undefined;
      };
      commitGarden({
        plantings: plantings.map((p) => (toMark(p) ? { ...p, plantedOn, outOn: outOn(p) } : p)),
      });
    },

    markOut: (plantingIds, date) => {
      if (isLocked('plantings')) return;
      const { plantings } = get().garden;
      const wanted = new Set(plantingIds);
      const outOn = date ?? undefined;
      const toMark = (p: Planting) =>
        wanted.has(p.id) &&
        p.outOn !== outOn &&
        p.plantedOn !== undefined &&
        (outOn === undefined || outOn >= p.plantedOn);
      if (!plantings.some(toMark)) return;
      commitGarden({ plantings: plantings.map((p) => (toMark(p) ? { ...p, outOn } : p)) });
    },

    markHardening: (seedlingIds, date) => {
      const { nursery } = get().garden;
      const wanted = new Set(seedlingIds);
      const hardeningSince = date ?? undefined;
      const toMark = (s: Seedling) => wanted.has(s.id) && s.hardeningSince !== hardeningSince;
      if (!nursery.seedlings.some(toMark)) return;
      const seedlings = nursery.seedlings.map((s) => {
        if (!toMark(s)) return s;
        const { hardeningSince: _, ...rest } = s;
        return hardeningSince ? { ...rest, hardeningSince } : rest;
      });
      commitNursery({ ...nursery, seedlings });
    },

    plantOut: (seedlingIds, parentId, plan, today) => {
      if (isLocked('plantings')) return [];
      const { garden } = get();
      const { nursery } = garden;
      const parent = plantableParents(garden).find((p) => p.id === parentId);
      const moves = planOut(garden, seedlingIds, parentId, plan, today);
      if (!parent || moves.length === 0) return [];

      const seedlings = new Map(nursery.seedlings.map((s) => [s.id, s]));
      const planned = new Map(garden.plantings.map((p) => [p.id, p]));
      const added: Planting[] = [];
      const ids = moves.map(({ seedlingId, replaces, at }) => {
        const seedling = seedlings.get(seedlingId)!;
        const { labelOverride } = seedling;
        const planting = createPlanting({
          ...asPlantedOut(seedling, plan, today),
          parentId,
          x: at?.x ?? 0,
          y: at?.y ?? 0,
          label: labelOverride || undefined,
        });
        if (replaces === undefined) {
          added.push(planting);
          return planting.id;
        }
        const old = planned.get(replaces)!;
        const taken = {
          ...old,
          ...at,
          label: planting.label,
          plantedOn: today,
          outOn: planting.outOn,
          planEntryId: planting.planEntryId ?? old.planEntryId,
        };
        if (at) {
          planned.delete(replaces);
          added.push(taken);
        } else {
          planned.set(replaces, taken);
        }
        return replaces;
      });
      const plantings = [...planned.values(), ...added];

      commitBoth({
        // Plants that only take places leave the others where they are.
        plantings:
          added.length > 0
            ? rearrangePlantings(plantings, parentId, parent, plan, today)
            : plantings,
        nursery: withoutSeedlings(nursery, new Set(moves.map((m) => m.seedlingId))),
      });
      const ui = useUiStore.getState();
      ui.setSelection(scrubSelection(ui.selectedIds, get().garden));
      return ids;
    },

    // --- Nursery ---

    addTray: (tray) => {
      const { nursery } = get().garden;
      commitNursery({ ...nursery, trays: [...nursery.trays, tray] });
      useUiStore.getState().bumpNurseryViewResetTick();
    },

    /** Add a tray without creating an undo entry — used when bootstrapping nursery mode. */
    addTraySilent: (tray) => {
      const { nursery } = get().garden;
      patch({ nursery: { ...nursery, trays: [...nursery.trays, tray] } });
      history.amend((step) =>
        step.nursery.trays.length > 0
          ? step
          : { ...step, nursery: { ...step.nursery, trays: [tray] } },
      );
    },

    removeTray: (trayId) => {
      const { nursery } = get().garden;
      commitNursery({
        ...nursery,
        trays: nursery.trays.filter((t) => t.id !== trayId),
        seedlings: nursery.seedlings.filter((s) => s.trayId !== trayId),
      });
    },

    renameTray: (trayId, label) => {
      const { nursery } = get().garden;
      const tray = nursery.trays.find((t) => t.id === trayId);
      if (!tray || tray.label === label) return;
      commitNursery({
        ...nursery,
        trays: nursery.trays.map((t) => (t.id === trayId ? { ...t, label } : t)),
      });
    },

    reorderTrays: (fromIndex, toIndex) => {
      const { nursery } = get().garden;
      const n = nursery.trays.length;
      if (fromIndex === toIndex) return;
      if (fromIndex < 0 || fromIndex >= n) return;
      if (toIndex < 0 || toIndex >= n) return;
      const next = nursery.trays.slice();
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      commitNursery({ ...nursery, trays: next });
    },

    sowCell: (trayId, row, col, cultivarId, opts) => {
      const { nursery } = get().garden;
      const tray = nursery.trays.find((t) => t.id === trayId);
      if (!tray) return;
      const slot = getCell(tray, row, col);
      if (!slot) return;
      if (slot.state === 'sown' && !opts?.replace) return;
      const replacedId = slot.state === 'sown' ? slot.seedlingId : null;
      const seedling = createSeedling({
        cultivarId,
        trayId,
        row,
        col,
        planEntryId: opts?.planEntryId,
      });
      const updatedTray = setCell(tray, row, col, { state: 'sown', seedlingId: seedling.id });
      const filteredSeedlings = replacedId
        ? nursery.seedlings.filter((s) => s.id !== replacedId)
        : nursery.seedlings;
      commitNursery({
        ...nursery,
        trays: nursery.trays.map((t) => (t.id === trayId ? updatedTray : t)),
        seedlings: [...filteredSeedlings, seedling],
      });
    },

    sowMany: (trayId, cultivarId, count, planEntryId) =>
      fillCells(trayId, cultivarId, { planEntryId }, () => true, count),

    fillTray: (trayId, cultivarId, opts) => {
      fillCells(trayId, cultivarId, opts, () => true);
    },

    fillRow: (trayId, row, cultivarId, opts) => {
      const { nursery } = get().garden;
      const tray = nursery.trays.find((t) => t.id === trayId);
      if (!tray || row < 0 || row >= tray.rows) return;
      fillCells(trayId, cultivarId, opts, (r, _c) => r === row);
    },

    fillColumn: (trayId, col, cultivarId, opts) => {
      const { nursery } = get().garden;
      const tray = nursery.trays.find((t) => t.id === trayId);
      if (!tray || col < 0 || col >= tray.cols) return;
      fillCells(trayId, cultivarId, opts, (_r, c) => c === col);
    },

    moveSeedling: (trayId, fromRow, fromCol, toRow, toCol) => {
      if (fromRow === toRow && fromCol === toCol) return;
      const { nursery } = get().garden;
      const tray = nursery.trays.find((t) => t.id === trayId);
      if (!tray) return;
      const fromSlot = getCell(tray, fromRow, fromCol);
      const toSlot = getCell(tray, toRow, toCol);
      if (!fromSlot || !toSlot) return;
      if (fromSlot.state !== 'sown' || !fromSlot.seedlingId) return;
      let updated = setCell(tray, toRow, toCol, { ...fromSlot });
      updated = setCell(updated, fromRow, fromCol, { ...toSlot });
      const movedIds = new Set<string>();
      if (fromSlot.seedlingId) movedIds.add(fromSlot.seedlingId);
      if (toSlot.seedlingId) movedIds.add(toSlot.seedlingId);
      const seedlings = nursery.seedlings.map((s) => {
        if (s.id === fromSlot.seedlingId) return { ...s, row: toRow, col: toCol };
        if (s.id === toSlot.seedlingId) return { ...s, row: fromRow, col: fromCol };
        return s;
      });
      commitNursery({
        ...nursery,
        trays: nursery.trays.map((t) => (t.id === trayId ? updated : t)),
        seedlings,
      });
    },

    moveSeedlingGroup: (trayId, moves) => {
      if (moves.length === 0) return;
      const { nursery } = get().garden;
      const tray = nursery.trays.find((t) => t.id === trayId);
      if (!tray) return;
      const movingIds = new Set(moves.map((m) => m.seedlingId));
      const seedlingById = new Map(nursery.seedlings.map((s) => [s.id, s]));
      // Skip the no-op case where every move keeps its seedling in place.
      let anyChange = false;
      for (const m of moves) {
        const s = seedlingById.get(m.seedlingId);
        if (!s) continue;
        if (s.row !== m.toRow || s.col !== m.toCol) {
          anyChange = true;
          break;
        }
      }
      if (!anyChange) return;
      // Start from a tray where every moving seedling's old slot is cleared.
      const slots = tray.slots.slice();
      for (const m of moves) {
        const s = seedlingById.get(m.seedlingId);
        if (!s || s.row == null || s.col == null) continue;
        const idx = s.row * tray.cols + s.col;
        if (slots[idx]?.seedlingId === m.seedlingId) {
          slots[idx] = { state: 'empty', seedlingId: null };
        }
      }
      // Then place each move into its target.
      for (const m of moves) {
        slots[m.toRow * tray.cols + m.toCol] = { state: 'sown', seedlingId: m.seedlingId };
      }
      const updatedTray = { ...tray, slots };
      const seedlings = nursery.seedlings.map((s) => {
        if (!movingIds.has(s.id)) return s;
        const m = moves.find((mm) => mm.seedlingId === s.id)!;
        return { ...s, trayId, row: m.toRow, col: m.toCol };
      });
      commitNursery({
        ...nursery,
        trays: nursery.trays.map((t) => (t.id === trayId ? updatedTray : t)),
        seedlings,
      });
    },

    moveSeedlingsAcrossTrays: (moves) => {
      if (moves.length === 0) return;
      const { nursery } = get().garden;
      const seedlingById = new Map(nursery.seedlings.map((s) => [s.id, s]));
      const trayById = new Map(nursery.trays.map((t) => [t.id, t]));

      // Validate every move references known entities and fits in its dest.
      for (const m of moves) {
        const tray = trayById.get(m.toTrayId);
        if (!tray) return;
        if (!trayById.has(m.fromTrayId)) return;
        if (!seedlingById.has(m.seedlingId)) return;
        if (m.toRow < 0 || m.toRow >= tray.rows) return;
        if (m.toCol < 0 || m.toCol >= tray.cols) return;
      }

      // Skip true no-ops (every move keeps its seedling in place).
      let anyChange = false;
      for (const m of moves) {
        const s = seedlingById.get(m.seedlingId)!;
        if (s.trayId !== m.toTrayId || s.row !== m.toRow || s.col !== m.toCol) {
          anyChange = true;
          break;
        }
      }
      if (!anyChange) return;

      const movingIds = new Set(moves.map((m) => m.seedlingId));

      // Conflict check: every destination cell must be free, or occupied by a
      // moving seedling. Reject the whole batch on any collision with a
      // non-mover. Also detect duplicate destinations within the batch.
      const destKey = (trayId: string, r: number, c: number) => `${trayId}:${r},${c}`;
      const destSeen = new Set<string>();
      for (const m of moves) {
        const k = destKey(m.toTrayId, m.toRow, m.toCol);
        if (destSeen.has(k)) return; // two moves into same dest cell
        destSeen.add(k);
        const tray = trayById.get(m.toTrayId)!;
        const slot = tray.slots[m.toRow * tray.cols + m.toCol];
        if (slot.state === 'sown' && slot.seedlingId && !movingIds.has(slot.seedlingId)) {
          return; // collision with a non-mover → reject batch
        }
      }

      // Apply: clone every affected tray's slots; clear sources first, then
      // place destinations.
      const affectedTrayIds = new Set<string>();
      for (const m of moves) {
        affectedTrayIds.add(m.fromTrayId);
        affectedTrayIds.add(m.toTrayId);
      }
      const slotsByTrayId = new Map<string, Tray['slots']>();
      for (const id of affectedTrayIds) {
        const t = trayById.get(id)!;
        slotsByTrayId.set(id, t.slots.slice());
      }

      for (const m of moves) {
        const s = seedlingById.get(m.seedlingId)!;
        if (s.trayId && s.row != null && s.col != null) {
          const slots = slotsByTrayId.get(s.trayId);
          if (slots) {
            const idx = s.row * trayById.get(s.trayId)!.cols + s.col;
            if (slots[idx]?.seedlingId === m.seedlingId) {
              slots[idx] = { state: 'empty', seedlingId: null };
            }
          }
        }
      }
      for (const m of moves) {
        const slots = slotsByTrayId.get(m.toTrayId)!;
        const tray = trayById.get(m.toTrayId)!;
        slots[m.toRow * tray.cols + m.toCol] = { state: 'sown', seedlingId: m.seedlingId };
      }

      const newTrays = nursery.trays.map((t) => {
        const slots = slotsByTrayId.get(t.id);
        return slots ? { ...t, slots } : t;
      });
      const newSeedlings = nursery.seedlings.map((s) => {
        if (!movingIds.has(s.id)) return s;
        const m = moves.find((mm) => mm.seedlingId === s.id)!;
        return { ...s, trayId: m.toTrayId, row: m.toRow, col: m.toCol };
      });

      commitNursery({ ...nursery, trays: newTrays, seedlings: newSeedlings });
    },

    pasteSeedlings: (trayId, seedlings) => {
      const { nursery } = get().garden;
      const tray = nursery.trays.find((t) => t.id === trayId);
      if (!tray) return [];
      const present = new Set(nursery.seedlings.map((s) => s.id));
      const cells = cellsToPasteIn(
        tray,
        seedlings.map(({ row, col }) => ({ row: row ?? 0, col: col ?? 0 })),
      );
      if (cells.length === 0) return [];
      const added = cells.map((cell, i): Seedling => {
        const old = seedlings[i];
        const { cultivarId, planEntryId } = old;
        const made = createSeedling({ cultivarId, planEntryId, trayId, ...cell });
        return present.has(old.id) ? made : { ...old, trayId, ...cell, id: made.id };
      });
      const filled = added.reduce(
        (t, { id }, i) => setCell(t, cells[i].row, cells[i].col, { state: 'sown', seedlingId: id }),
        tray,
      );
      commitNursery({
        ...nursery,
        trays: nursery.trays.map((t) => (t.id === trayId ? filled : t)),
        seedlings: [...nursery.seedlings, ...added],
      });
      return added;
    },

    clearCell: (trayId, row, col) => {
      const { nursery } = get().garden;
      const tray = nursery.trays.find((t) => t.id === trayId);
      if (!tray) return;
      const slot = getCell(tray, row, col);
      if (!slot || slot.state === 'empty') return;
      const seedlingId = slot.seedlingId;
      const updatedTray = setCell(tray, row, col, { state: 'empty', seedlingId: null });
      commitNursery({
        ...nursery,
        trays: nursery.trays.map((t) => (t.id === trayId ? updatedTray : t)),
        seedlings: nursery.seedlings.filter((s) => s.id !== seedlingId),
      });
    },

    // --- History ---

    checkpoint,
    continueStep: (step, change) => {
      const last = history.nextUndo();
      isContinuing = step !== null && step === last;
      try {
        change();
      } finally {
        isContinuing = false;
      }
      const now = history.nextUndo();
      return now === last && step !== last ? null : now;
    },
    undo: () => travel('undo'),
    redo: () => travel('redo'),
    canUndo: history.canUndo,
    canRedo: history.canRedo,
  };
});

// Any change to the garden, one with no undo step included, ends what the last move had to say.
useGardenStore.subscribe((state, before) => {
  if (state.garden !== before.garden) useUiStore.getState().setNotice(null);
});
