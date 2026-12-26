import { CROP_TIMING, type CropTiming, createPlan, type Plan, type PlanEntry } from '@eric/planner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type GroundTime,
  groundTimes,
  isInGround,
  outDateFor,
  overlaps,
  seasonOf,
  timeFor,
} from './groundTime';
import * as schedule from './placedPlantSchedule';
import { createGarden, createPlanting } from './types';

const TODAY = '2027-01-01';
const days = (ideal: number) => ({ min: ideal, ideal, max: ideal });

// Its own endings, so that better sources for the real ones change nothing here.
const real: Record<string, CropTiming> = {};
beforeEach(() => {
  const give = (id: string, ending: Partial<CropTiming>) => {
    real[id] = CROP_TIMING[id];
    CROP_TIMING[id] = { ...real[id], ...ending };
  };
  const { direct } = CROP_TIMING.peas.methods;
  if (!direct) throw new Error('Peas are sown outdoors.');
  give('peas', {
    ends: 'picked',
    methods: { direct: { ...direct, picking: { first: days(63), lasts: days(14) } } },
  });
  give('tomato', { ends: 'frost' });
  give('kale', { ends: 'stays' });
});
afterEach(() => {
  Object.assign(CROP_TIMING, real);
  vi.restoreAllMocks();
});

function planWith(entries: PlanEntry[] = [], year = 2027): Plan {
  const plan = createPlan({ id: 'p', name: 'plan', year });
  return {
    ...plan,
    climate: { ...plan.climate, zone: '6b', lastFrost: '04-20', firstFrost: '10-14' },
    entries,
  };
}
const entry = (cultivarId: string, more: Partial<PlanEntry> = {}): PlanEntry => ({
  id: cultivarId,
  cultivarId,
  cropId: cultivarId,
  ...more,
});
const time = (from: string | null, to: string | null): GroundTime => ({
  from,
  to,
  estimated: false,
});

describe('the time a plant is in the ground', () => {
  it("is a planned plant's outdoor date to the estimate for its crop", () => {
    expect(timeFor({ cultivarId: 'peas' }, planWith([entry('peas')]), TODAY)).toEqual({
      from: '2027-03-23',
      to: '2027-06-08',
      estimated: true,
      basis: '11 weeks after sowing',
    });
    expect(timeFor({ cultivarId: 'tomato' }, planWith(), TODAY)).toMatchObject({
      from: '2027-05-04',
      to: '2027-10-14',
      estimated: true,
    });
  });

  it("ends a planned plant on its entry's date, by hand", () => {
    const plan = planWith([entry('kale', { outdoorDate: '2027-04-01', outDate: '2027-11-01' })]);
    expect(timeFor({ cultivarId: 'kale' }, plan, TODAY)).toMatchObject({
      from: '2027-04-01',
      to: '2027-11-01',
      estimated: false,
    });
  });

  it("has a planted plant's own dates, whatever its entry says", () => {
    const plan = planWith([entry('kale', { outdoorDate: '2027-04-01', outDate: '2027-11-01' })]);
    const planted = { cultivarId: 'kale', plantedOn: '2026-05-01', outOn: '2026-11-01' };
    expect(timeFor(planted, plan, TODAY)).toEqual(time('2026-05-01', '2026-11-01'));
    expect(timeFor({ ...planted, outOn: undefined }, plan, TODAY).to).toBeNull();
  });

  it('counts an estimate from the day a plant was planted', () => {
    const peas = { cultivarId: 'peas', plantedOn: '2027-04-01' };
    expect(timeFor(peas, planWith(), TODAY)).toMatchObject({ to: '2027-06-17', estimated: true });
    const tomato = { cultivarId: 'tomato', plantedOn: '2026-05-10' };
    expect(timeFor(tomato, planWith(), TODAY).to).toBe('2026-10-14');
  });

  it('is one day for a plant that came out the day it was planted', () => {
    const plant = { cultivarId: 'peas', plantedOn: '2027-04-30', outOn: '2027-04-30' };
    expect(timeFor(plant, null, TODAY)).toEqual(time('2027-04-30', '2027-05-01'));
  });

  it('is always, for a planned plant with no date, and has no estimate without a plan', () => {
    expect(timeFor({ cultivarId: 'peas' }, null, TODAY)).toEqual(time(null, null));
    const noFrost = createPlan({ id: 'p', name: 'plan', year: 2027 });
    expect(timeFor({ cultivarId: 'peas' }, noFrost, TODAY)).toEqual(time(null, null));
    expect(timeFor({ cultivarId: 'peas', plantedOn: '2027-04-01' }, null, TODAY)).toEqual(
      time('2027-04-01', null),
    );
    expect(timeFor({ cultivarId: 'no.such' }, planWith(), TODAY)).toEqual(time(null, null));
  });

  it('is worked out once for plants that are alike', () => {
    const spy = vi.spyOn(schedule, 'planPlant');
    const garden = createGarden({ name: 'g', widthFt: 50, lengthFt: 50 });
    garden.plantings = Array.from({ length: 2200 }, (_, i) =>
      createPlanting({ parentId: 'b', x: i, y: 0, cultivarId: i % 2 ? 'peas' : 'tomato' }),
    );
    const times = groundTimes(garden, planWith(), TODAY);
    expect(times.size).toBe(2200);
    expect(times.get(garden.plantings[1].id)?.to).toBe('2027-06-08');
    expect(spy.mock.calls.length).toBeLessThanOrEqual(2);
  });
});

describe('times compared', () => {
  const peas = time('2027-03-23', '2027-06-08');
  it.each([
    [time('2027-06-08', '2027-10-14'), false],
    [time('2027-06-07', '2027-10-14'), true],
    [time('2026-05-01', '2027-03-23'), false],
    [time('2027-04-01', '2027-04-02'), true],
    [time(null, null), true],
    [time('2027-06-08', null), false],
    [time('2026-01-01', null), true],
  ])('%j overlaps peas: %s', (other, expected) => {
    expect(overlaps(peas, other)).toBe(expected);
    expect(overlaps(other, peas)).toBe(expected);
  });

  it('has a plant there on its first day and gone on its last', () => {
    expect(isInGround(peas, '2027-03-22')).toBe(false);
    expect(isInGround(peas, '2027-03-23')).toBe(true);
    expect(isInGround(peas, '2027-06-07')).toBe(true);
    expect(isInGround(peas, '2027-06-08')).toBe(false);
  });
});

it('has a season of twelve months, from July in the south', () => {
  const plan = planWith();
  expect(seasonOf(plan, TODAY)).toEqual({ from: '2027-01-01', to: '2028-01-01' });
  const south: Plan = { ...plan, climate: { ...plan.climate, hemisphere: 'south' } };
  expect(seasonOf(south, TODAY)).toEqual({ from: '2027-07-01', to: '2028-07-01' });
  expect(seasonOf(null, '2026-08-09')).toEqual({ from: '2026-01-01', to: '2027-01-01' });
});

it("takes an entry's day out of the ground only where it is after the planting", () => {
  const plan = planWith([entry('kale', { outDate: '2027-11-01' })]);
  expect(outDateFor({ cultivarId: 'kale' }, plan, '2027-05-01')).toBe('2027-11-01');
  expect(outDateFor({ cultivarId: 'kale' }, plan, '2027-11-01')).toBeUndefined();
  expect(outDateFor({ cultivarId: 'peas' }, plan, '2027-05-01')).toBeUndefined();
  expect(outDateFor({ cultivarId: 'kale' }, null, '2027-05-01')).toBeUndefined();
});
