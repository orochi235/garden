import type { Plan, PlanEntry, PlannedStep } from '@eric/planner';
import type { Collection } from './collection';
import { planPlant } from './placedPlantSchedule';
import { entryFor, type PlantRef } from './planLinks';

export interface DueJob {
  /** Unique in a list, and the same between renders. */
  key: string;
  /** Null for plants in no entry. */
  entryId: string | null;
  cultivarId: string;
  actionId: string;
  label: string;
  date: string;
  /** How many plants it is for. */
  count: number;
  when:
    | { kind: 'on'; date: string }
    | { kind: 'by'; date: string }
    | { kind: 'before-transplant' }
    | { kind: 'order-now' };
}

export interface DueResult {
  jobs: DueJob[];
  /** Cultivars with seedlings whose crop has no indoor timing. */
  noIndoorTiming: string[];
}

const STEP_ORDER = ['order', 'sow', 'harden-off', 'transplant', 'sow-outdoors', 'plant-out'];

/** The plants of one entry, or of one cultivar with no entry, that aren't planted yet. */
interface Group {
  cultivarId: string;
  entry: PlanEntry | undefined;
  planned: number;
  seedlings: number;
}

function groupPlants(plants: PlantRef[], plan: Plan): Map<string, Group> {
  const groups = new Map<string, Group>();
  for (const plant of plants) {
    if (plant.stage === 'planted') continue;
    const { cultivarId } = plant;
    const entry = entryFor(plant, plan);
    const key = entry ? `entry:${entry.id}` : `cultivar:${cultivarId}`;
    const group = groups.get(key) ?? { cultivarId, entry, planned: 0, seedlings: 0 };
    if (plant.stage === 'seedling') group.seedlings++;
    else group.planned++;
    groups.set(key, group);
  }
  return groups;
}

/** When a step is to be done, or nothing once it is too late for it. */
function whenDue(
  step: PlannedStep,
  steps: PlannedStep[],
  today: string,
): DueJob['when'] | undefined {
  if (today <= step.date) return { kind: 'on', date: step.date };
  if (step.actionId === 'order') return step.overdue ? { kind: 'order-now' } : undefined;
  if (step.actionId === 'harden-off') {
    const transplant = steps.find((s) => s.actionId === 'transplant');
    return transplant && whenDue(transplant, steps, today) && { kind: 'before-transplant' };
  }
  return today <= step.latest ? { kind: 'by', date: step.latest } : undefined;
}

const isForSeedlings = (actionId: string) => actionId === 'harden-off' || actionId === 'transplant';

/**
 * What is still to do for some plants, soonest first. `scope` is the plants asked about; `all` is
 * every plant, which decides what is already sown.
 */
export function dueJobs(
  scope: PlantRef[],
  all: PlantRef[],
  plan: Plan,
  today: string,
  collection?: Collection,
): DueResult {
  const totals = groupPlants(all, plan);
  const jobs: DueJob[] = [];
  const noIndoorTiming = new Set<string>();

  for (const [groupKey, group] of groupPlants(scope, plan)) {
    const { cultivarId, entry, planned, seedlings } = group;
    const add = (
      steps: PlannedStep[],
      keyPrefix: string,
      countFor: (actionId: string) => number,
    ) => {
      for (const step of steps) {
        const { actionId, label, date } = step;
        const count = countFor(actionId);
        const when = count > 0 ? whenDue(step, steps, today) : undefined;
        if (!when) continue;
        const key = `${keyPrefix}:${actionId}`;
        jobs.push({
          key,
          entryId: entry?.id ?? null,
          cultivarId,
          actionId,
          label,
          date,
          count,
          when,
        });
      }
    };
    const datedAs = (stage: 'planned' | 'seedling') =>
      planPlant({ id: groupKey, cultivarId, stage }, entry, plan, today, collection);

    const own = datedAs('planned');
    if (own?.method === 'indoors') {
      // A seedling and a planned plant are one plant at two stages, so neither adds to the other.
      const total = totals.get(groupKey) ?? group;
      const toSow = Math.min(planned, Math.max(0, total.planned - total.seedlings));
      add(own.steps, groupKey, (id) => (isForSeedlings(id) ? Math.max(planned, seedlings) : toSow));
      continue;
    }
    add(own?.steps ?? [], groupKey, () => planned);
    if (seedlings === 0) continue;
    const indoors = datedAs('seedling');
    if (indoors?.flags.includes('no-timing')) noIndoorTiming.add(cultivarId);
    add(indoors?.steps ?? [], `${groupKey}:seedlings`, (id) =>
      isForSeedlings(id) ? seedlings : 0,
    );
  }

  jobs.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      STEP_ORDER.indexOf(a.actionId) - STEP_ORDER.indexOf(b.actionId),
  );
  return { jobs, noIndoorTiming: [...noIndoorTiming] };
}

/** The jobs that a job kept past its own date leads to. */
const LEADS_TO: Partial<Record<DueJob['when']['kind'], string[]>> = {
  'order-now': ['sow', 'sow-outdoors', 'plant-out'],
  'before-transplant': ['transplant'],
};

/**
 * The one job to show for a plant, or for the plants of one entry. A late order, or hardening off,
 * gives way once the job it leads to has reached its own date.
 */
export function firstJob(
  scope: PlantRef[],
  all: PlantRef[],
  plan: Plan,
  today: string,
  collection?: Collection,
): DueJob | undefined {
  const { jobs } = dueJobs(scope, all, plan, today, collection);
  return jobs.find(({ when }) => {
    const next = LEADS_TO[when.kind] ?? [];
    return !jobs.some((job) => next.includes(job.actionId) && job.date <= today);
  });
}

/** The first job for an entry, as if one plant were planned when it has none placed. */
export function nextJob(
  entry: PlanEntry,
  all: PlantRef[],
  plan: Plan,
  today: string,
  collection?: Collection,
): DueJob | undefined {
  const { id: planEntryId, cultivarId } = entry;
  const placed = all.filter(
    (p) => p.cultivarId === cultivarId && entryFor(p, plan)?.id === planEntryId,
  );
  const unplaced: PlantRef = { id: '', cultivarId, stage: 'planned', parentId: '', planEntryId };
  const plants = placed.length > 0 ? placed : [unplaced];
  return firstJob(plants, plants, plan, today, collection);
}
