import {
  copyPlanToYear,
  createPlan,
  defaultPlanYear,
  type Plan,
  type PlanEntry,
  setPlanYear,
  validatePlan,
  yearForHemisphere,
} from '@eric/planner';
import {
  localStorageAdapter,
  openRecordsSync,
  readLocal,
  type SyncStorageAdapter,
  writeLocal,
} from '@weasel-js/storage';
import { create } from 'zustand';
import { generateId } from '../utils/id';

const PREFIX = 'garden-planner-plans/';
const CURRENT_KEY = 'garden-planner-current-plan';

/**
 * The plan a stored record holds, or null for one this build must not touch:
 * damaged, saved by a newer version, or filed under an id that isn't its own.
 */
function readPlan(name: string, value: unknown): Plan | null {
  try {
    const plan = validatePlan(value);
    return plan.id === name ? plan : null;
  } catch {
    return null;
  }
}

/** Whether a write has been refused since `flushPlans` last answered. */
let refused = false;

/**
 * `localStorage`, except that it never writes over or deletes a record that
 * isn't a plan. The check is made as the write lands, so it covers a write that
 * was queued before another tab changed the record.
 */
const planStorage: SyncStorageAdapter = {
  ...localStorageAdapter,
  set: async (key, value) => {
    if (keepOut(key)) return;
    await localStorageAdapter.set(key, value);
  },
  delete: async (key) => {
    if (keepOut(key)) return;
    await localStorageAdapter.delete(key);
  },
};

function keepOut(key: string): boolean {
  const held = readLocal(key);
  const name = key.slice(PREFIX.length);
  if (held === undefined || readPlan(name, held)) return false;
  // Refused quietly: a rejected write would stay queued and be tried forever.
  refused = true;
  forget(name);
  return true;
}

const records = openRecordsSync({ storage: planStorage, prefix: PREFIX });

/** Whether any record has this id, including ones that didn't load. */
function taken(id: string): boolean {
  // Storage is asked too: another tab's record may not have been announced yet.
  return records.has(id) || readLocal(PREFIX + id) !== undefined;
}

function freshId(): string {
  let id = generateId();
  while (taken(id)) id = generateId();
  return id;
}

/** `preferred` if it is among `plans`, otherwise the first of them. */
function pickCurrent(plans: Plan[], preferred: unknown): string | null {
  return (plans.find((p) => p.id === preferred) ?? plans[0])?.id ?? null;
}

function today(): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** The name a new plan is given. */
const generatedName = (year: number) => `${year} plan`;

/** The plan moved to `year`. A generated name follows it; one the gardener wrote stays. */
function moveToYear(plan: Plan, year: number): Plan {
  const moved = setPlanYear(plan, year);
  if (plan.name !== generatedName(plan.year)) return moved;
  return { ...moved, name: generatedName(year) };
}

interface PlanStore {
  plans: Plan[];
  currentPlanId: string | null;
  createPlan(): Plan;
  selectPlan(id: string): void;
  /** Adds an opened file and makes it current. A clashing id gets a new one. */
  addPlan(plan: Plan): void;
  copyToYear(id: string, year: number): Plan;
  deletePlan(id: string): void;
  updatePlan(id: string, patch: Partial<Pick<Plan, 'name' | 'climate' | 'orderLeadWeeks'>>): void;
  setYear(id: string, year: number): void;
  addEntries(id: string, cultivars: { cultivarId: string; cropId: string }[]): void;
  updateEntry(
    id: string,
    entryId: string,
    patch: Partial<Pick<PlanEntry, 'method' | 'outdoorDate'>>,
  ): void;
  removeEntry(id: string, entryId: string): void;
}

const loaded = records.entries().flatMap(([name, value]) => readPlan(name, value) ?? []);

export const usePlanStore = create<PlanStore>((set, get) => {
  const choose = (id: string | null) => {
    set({ currentPlanId: id });
    writeLocal(CURRENT_KEY, id ?? undefined);
  };

  /** Adds a valid new plan and makes it current. */
  const add = (plan: Plan): Plan => {
    const valid = validatePlan(plan);
    set({ plans: [...get().plans, valid] });
    records.set(valid.id, valid);
    choose(valid.id);
    return valid;
  };

  /** Saves what `change` makes of a plan, throwing if it couldn't be loaded again. */
  const edit = (id: string, change: (plan: Plan) => Plan) => {
    const plan = get().plans.find((p) => p.id === id);
    if (!plan) return;
    const valid = validatePlan(change(plan));
    set({ plans: get().plans.map((p) => (p.id === id ? valid : p)) });
    records.set(id, valid);
  };

  return {
    plans: loaded,
    currentPlanId: pickCurrent(loaded, readLocal(CURRENT_KEY)),

    createPlan: () => {
      const year = defaultPlanYear(today(), 'north');
      return add(createPlan({ id: freshId(), name: generatedName(year), year }));
    },

    selectPlan: (id) => {
      if (get().plans.some((p) => p.id === id)) choose(id);
    },

    addPlan: (plan) => {
      add(taken(plan.id) ? { ...plan, id: freshId() } : plan);
    },

    copyToYear: (id, year) => {
      const plan = get().plans.find((p) => p.id === id);
      if (!plan) throw new Error(`No plan with id "${id}"`);
      return add(copyPlanToYear(plan, year, freshId));
    },

    deletePlan: (id) => {
      if (!get().plans.some((p) => p.id === id)) return;
      const plans = get().plans.filter((p) => p.id !== id);
      set({ plans });
      records.delete(id);
      if (get().currentPlanId === id) choose(pickCurrent(plans, null));
    },

    updatePlan: (id, patch) =>
      edit(id, (plan) => {
        const next = { ...plan, ...patch };
        if (!patch.climate) return next;
        const { year, yearChosen } = yearForHemisphere(plan, patch.climate.hemisphere, today());
        return { ...moveToYear(next, year), yearChosen };
      }),

    setYear: (id, year) => edit(id, (plan) => ({ ...moveToYear(plan, year), yearChosen: true })),

    addEntries: (id, cultivars) =>
      edit(id, (plan) => ({
        ...plan,
        entries: [
          ...plan.entries,
          ...cultivars.map(({ cultivarId, cropId }) => ({ id: generateId(), cultivarId, cropId })),
        ],
      })),

    updateEntry: (id, entryId, patch) =>
      edit(id, (plan) => ({
        ...plan,
        entries: plan.entries.map((e) => (e.id === entryId ? { ...e, ...patch } : e)),
      })),

    removeEntry: (id, entryId) =>
      edit(id, (plan) => ({ ...plan, entries: plan.entries.filter((e) => e.id !== entryId) })),
  };
});

/** Takes a plan off the screen without touching its record. */
function forget(id: string): void {
  const { plans, currentPlanId } = usePlanStore.getState();
  const rest = plans.filter((p) => p.id !== id);
  usePlanStore.setState({ plans: rest, currentPlanId: pickCurrent(rest, currentPlanId) });
}

// Another tab's changes. The stored choice of plan is left to whichever tab made it.
records.subscribe((changes) => {
  for (const { name, value, origin } of changes) {
    if (origin !== 'remote') continue;
    const plan = readPlan(name, value);
    if (!plan) {
      forget(name);
      continue;
    }
    const { plans, currentPlanId } = usePlanStore.getState();
    const next = plans.some((p) => p.id === name)
      ? plans.map((p) => (p.id === name ? plan : p))
      : [...plans, plan];
    usePlanStore.setState({ plans: next, currentPlanId: pickCurrent(next, currentPlanId) });
  }
});

export function useCurrentPlan(): Plan | null {
  return usePlanStore((s) => s.plans.find((p) => p.id === s.currentPlanId) ?? null);
}

/**
 * Writes anything still waiting. False when some of it couldn't be saved,
 * including a write refused since the last call.
 */
export async function flushPlans(): Promise<boolean> {
  const written = await records.flush();
  const saved = written && !refused;
  refused = false;
  return saved;
}
