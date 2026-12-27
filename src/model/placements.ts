import type { Plan } from '@eric/planner';
import { findCultivar } from './collection';
import { groundTimes, seasonOf } from './groundTime';
import { placeLabels } from './placeLabels';
import { entryFor, isToPlant, type PlantRef, plantRefs, type Stage } from './planLinks';
import type { Garden } from './types';

const STAGES: Stage[] = ['planned', 'planted', 'finished', 'seedling'];

/** Every plant that counts for the plan: all but those that came out before its season began. */
export function plantsFor(garden: Garden, plan: Plan, today: string): PlantRef[] {
  const times = groundTimes(garden, plan, today);
  const { from } = seasonOf(plan, today);
  return plantRefs(garden, today).filter((plant) => {
    const out = times.get(plant.id)?.to;
    return isToPlant(plant) || !out || out > from;
  });
}

export interface Placement {
  parentId: string;
  label: string;
  stage: Stage;
  plantIds: string[];
}

/**
 * Where each entry's plants are, by entry id, with nothing for an entry that has none. Places are in
 * the order the garden holds beds, then zones, then trays. In one bed, planned comes before planted,
 * and that before finished.
 */
export function placementsByEntry(
  garden: Garden,
  plan: Plan,
  today: string,
): Map<string, Placement[]> {
  const plantsIn = new Map<string, PlantRef[]>();
  for (const plant of plantsFor(garden, plan, today)) {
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
  const growing = new Set(plantsFor(garden, plan, today).map((p) => p.cultivarId));
  return [...growing].flatMap((cultivarId) => {
    const cultivar = planned.has(cultivarId)
      ? undefined
      : findCultivar(garden.collection, cultivarId);
    return cultivar ? [{ cultivarId, cropId: cultivar.speciesId }] : [];
  });
}
