import { type Method, type Plan, type PlanEntry, timingFor } from '@eric/planner';
import { type Collection, findCultivar } from './collection';
import { placeLabels } from './placeLabels';
import { getSpecies } from './species';
import type { Garden, Planting } from './types';

/** A plant in a bed is planned until it has a planting date, and finished once the day it comes out is here. */
export type Stage = 'planned' | 'planted' | 'finished' | 'seedling';

const STAGES: Stage[] = ['planned', 'planted', 'finished', 'seedling'];

export interface PlantRef {
  id: string;
  cultivarId: string;
  stage: Stage;
  /** A bed, zone, or tray. */
  parentId: string;
  planEntryId?: string;
  label?: string;
  /** The day a seedling began hardening off. */
  hardeningSince?: string;
}

export function plantingStage(
  { plantedOn, outOn }: Pick<Planting, 'plantedOn' | 'outOn'>,
  today: string,
): Stage {
  if (!plantedOn) return 'planned';
  return outOn && outOn <= today ? 'finished' : 'planted';
}

/** Whether a plant is still to go in the ground, so that there are jobs for it. */
export const isToPlant = ({ stage }: Pick<PlantRef, 'stage'>) =>
  stage === 'planned' || stage === 'seedling';

/** Every planting, and every seedling that is in a tray. */
export function plantRefs(garden: Garden, today: string): PlantRef[] {
  return [
    ...garden.plantings.map(
      (p): PlantRef => ({
        id: p.id,
        cultivarId: p.cultivarId,
        stage: plantingStage(p, today),
        parentId: p.parentId,
        planEntryId: p.planEntryId,
        label: p.label,
      }),
    ),
    ...garden.nursery.seedlings.flatMap((s): PlantRef[] =>
      s.trayId === null
        ? []
        : [
            {
              id: s.id,
              cultivarId: s.cultivarId,
              stage: 'seedling',
              parentId: s.trayId,
              planEntryId: s.planEntryId,
              label: s.labelOverride ?? undefined,
              hardeningSince: s.hardeningSince,
            },
          ],
    ),
  ];
}

/** The entry's own method, or its crop's default, which also stands in for one the crop lacks. */
export function entryMethod(entry: PlanEntry): Method | undefined {
  const crop = timingFor(entry.cropId, entry.cultivarId);
  if (!crop) return entry.method;
  return entry.method && crop.methods[entry.method] ? entry.method : crop.defaultMethod;
}

/** What a view calls a plan: one read from a file can have a blank name. */
export const planName = (plan: Pick<Plan, 'name'> | null): string =>
  plan?.name.trim() || 'Your plan';

/** What a view calls an entry's crop: its species, where the garden doesn't have the cultivar. */
export const entryName = ({ cultivarId, cropId }: PlanEntry, collection?: Collection): string =>
  findCultivar(collection, cultivarId)?.name ?? getSpecies(cropId)?.name ?? cultivarId;

const isIndoors = (entry: PlanEntry) => entryMethod(entry) === 'indoors';

/**
 * The plan entry a plant belongs to: the one it links to, if that is in this plan and for the same
 * cultivar, or else the first for its cultivar. An unlinked seedling prefers one started indoors.
 */
export function entryFor(
  plant: Pick<PlantRef, 'cultivarId' | 'stage' | 'planEntryId'>,
  plan: Plan,
): PlanEntry | undefined {
  const entries = plan.entries.filter((e) => e.cultivarId === plant.cultivarId);
  return (
    entries.find((e) => e.id === plant.planEntryId) ??
    (plant.stage === 'seedling' ? entries.find(isIndoors) : undefined) ??
    entries[0]
  );
}

/** What a view calls a plant's crop. */
export function plantName(
  plant: Parameters<typeof entryFor>[0],
  plan: Plan,
  collection?: Collection,
): string {
  const entry = entryFor(plant, plan);
  if (entry) return entryName(entry, collection);
  return findCultivar(collection, plant.cultivarId)?.name ?? plant.cultivarId;
}

/**
 * The entry to link when a cultivar is placed: the only candidate, or none. In a tray, only entries
 * started indoors count.
 */
export function soleEntry(cultivarId: string, inTray: boolean, plan: Plan): PlanEntry | undefined {
  const candidates = plan.entries.filter(
    (e) => e.cultivarId === cultivarId && (!inTray || isIndoors(e)),
  );
  return candidates.length === 1 ? candidates[0] : undefined;
}

export interface Placement {
  parentId: string;
  label: string;
  stage: Stage;
  plantIds: string[];
}

/**
 * Where each entry's plants are, by entry id, with nothing for an entry that has none. Places are in
 * the order the garden holds beds, then zones, then trays. In one bed, planned comes before planted, and that before finished.
 */
export function placementsByEntry(
  garden: Garden,
  plan: Plan,
  today: string,
): Map<string, Placement[]> {
  const plantsIn = new Map<string, PlantRef[]>();
  for (const plant of plantRefs(garden, today)) {
    const plants = plantsIn.get(plant.parentId);
    if (plants) plants.push(plant);
    else plantsIn.set(plant.parentId, [plant]);
  }

  const byEntry = new Map<string, Placement[]>();
  for (const [parentId, label] of placeLabels(garden)) {
    for (const stage of STAGES) {
      const here = new Map<string, Placement>();
      for (const plant of plantsIn.get(parentId) ?? []) {
        const entry = plant.stage === stage ? entryFor(plant, plan) : undefined;
        if (!entry) continue;
        const placement = here.get(entry.id);
        if (placement) placement.plantIds.push(plant.id);
        else here.set(entry.id, { parentId, label, stage, plantIds: [plant.id] });
      }
      for (const [entryId, placement] of here) {
        byEntry.set(entryId, [...(byEntry.get(entryId) ?? []), placement]);
      }
    }
  }
  return byEntry;
}

/**
 * Cultivars growing or planned here with no entry, each once. One this garden doesn't know is left
 * out, as there is no crop to plan it as.
 */
export function unplanned(
  garden: Garden,
  plan: Plan,
  today: string,
): { cultivarId: string; cropId: string }[] {
  const planned = new Set(plan.entries.map((e) => e.cultivarId));
  const growing = new Set(plantRefs(garden, today).map((p) => p.cultivarId));
  return [...growing].flatMap((cultivarId) => {
    const cultivar = planned.has(cultivarId)
      ? undefined
      : findCultivar(garden.collection, cultivarId);
    return cultivar ? [{ cultivarId, cropId: cultivar.speciesId }] : [];
  });
}
