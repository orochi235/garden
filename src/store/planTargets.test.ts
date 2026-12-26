import { createPlan, type PlanEntry } from '@eric/planner';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { usePlanStore } from './planStore';
import { linkFor } from './planTargets';

const BASIL: PlanEntry = { id: 'a', cultivarId: 'basil', cropId: 'basil' };
const BASIL_LATER: PlanEntry = { ...BASIL, id: 'b', outdoorDate: '2027-06-15' };
const BASIL_DIRECT: PlanEntry = { ...BASIL, id: 'd', method: 'direct' };

const planOf = (id: string, ...entries: PlanEntry[]) => ({
  ...createPlan({ id, name: id, year: 2027 }),
  entries,
});
/** Makes these the only plans, the first of them current. */
const setPlans = (...plans: ReturnType<typeof planOf>[]) =>
  usePlanStore.setState({ plans, currentPlanId: plans[0]?.id ?? null });

const inBed = { inTray: false };
const inTray = { inTray: true };

describe('linkFor', () => {
  beforeEach(() => setPlans());
  afterEach(() => setPlans());

  it('gives the only entry for the cultivar', () => {
    setPlans(planOf('now', BASIL));
    expect(linkFor('basil', inBed)).toBe('a');
    expect(linkFor('tomato', inBed)).toBeUndefined();
  });

  it('gives none when there are two entries, or no plan', () => {
    expect(linkFor('basil', inBed)).toBeUndefined();
    setPlans(planOf('now', BASIL, BASIL_LATER));
    expect(linkFor('basil', inBed)).toBeUndefined();
  });

  it('counts only entries started indoors in a tray', () => {
    setPlans(planOf('now', BASIL_DIRECT));
    expect(linkFor('basil', inBed)).toBe('d');
    expect(linkFor('basil', inTray)).toBeUndefined();
    setPlans(planOf('now', BASIL_DIRECT, BASIL_LATER));
    expect(linkFor('basil', inBed)).toBeUndefined();
    expect(linkFor('basil', inTray)).toBe('b');
  });

  it('looks only in the current plan', () => {
    setPlans(planOf('now'), planOf('last', BASIL));
    expect(linkFor('basil', inBed)).toBeUndefined();
  });

  it('keeps the entry it is given, even one no longer in the plan', () => {
    setPlans(planOf('now', BASIL));
    expect(linkFor('basil', { ...inBed, planEntryId: 'b' })).toBe('b');
    setPlans();
    expect(linkFor('basil', { ...inTray, planEntryId: 'b' })).toBe('b');
  });
});
