import { describe, expect, it } from 'vitest';
import { estimateOut } from './outOfGround';
import { copyPlanToYear, createPlan, validatePlan } from './plan';
import { planEntry } from './rules';
import type { Climate, CropTiming, MethodTiming, Range } from './types';

const seasonal: Climate = {
  source: 'typed',
  hemisphere: 'north',
  zone: '4b',
  lastFrost: '04-20',
  firstFrost: '10-14',
  frostPattern: 'seasonal',
};
const frostFree: Climate = {
  ...seasonal,
  zone: '10b',
  lastFrost: null,
  firstFrost: null,
  frostPattern: 'frost-free',
};
const south: Climate = {
  ...seasonal,
  hemisphere: 'south',
  lastFrost: '09-20',
  firstFrost: '05-10',
};

const days = (ideal: number): Range => ({ min: ideal - 7, ideal, max: ideal + 7 });
const outdoor: MethodTiming['outdoor'] = {
  anchor: 'last-frost',
  weeks: { min: -4, ideal: -4, max: 0 },
};
const base = { cropId: 'x', defaultMethod: 'direct' as const, sources: ['x'] };

/** Picked 63 days after sowing or 42 after transplanting, for two weeks. */
const peas: CropTiming = {
  ...base,
  ends: 'picked',
  methods: {
    direct: { outdoor, picking: { first: days(63), lasts: days(14) } },
    indoors: {
      outdoor,
      weeksIndoors: days(4),
      picking: { first: days(42), lasts: days(14) },
    },
  },
};
const corn: CropTiming = { ...peas, frostTender: true };
const tomato: CropTiming = { ...base, ends: 'frost', methods: { direct: { outdoor } } };
const mint: CropTiming = { ...base, ends: 'stays', methods: { direct: { outdoor } } };
const lavender: CropTiming = { ...mint, minZone: 5 };

describe('estimateOut', () => {
  it('counts a picked crop from the day it goes in to the end of picking', () => {
    expect(estimateOut(peas, 'direct', '2027-03-23', seasonal)).toEqual({
      date: '2027-06-08',
      basis: '11 weeks after sowing',
    });
    expect(estimateOut(peas, 'indoors', '2027-03-23', seasonal)).toEqual({
      date: '2027-05-18',
      basis: '8 weeks after transplanting',
    });
  });

  it('counts one that is planted, in days where they make no whole weeks', () => {
    const garlic: CropTiming = {
      ...base,
      ends: 'picked',
      methods: {
        plant: { outdoor, material: 'cloves', picking: { first: days(270), lasts: days(0) } },
      },
    };
    expect(estimateOut(garlic, 'plant', '2027-10-21', seasonal)).toEqual({
      date: '2028-07-17',
      basis: '270 days after planting',
    });
  });

  it('ends a picked crop at first frost only if frost kills it', () => {
    expect(estimateOut(corn, 'direct', '2027-08-15', seasonal)).toEqual({
      date: '2027-10-14',
      basis: 'on first frost',
    });
    expect(estimateOut(peas, 'direct', '2027-08-15', seasonal)?.date).toBe('2027-10-31');
    expect(estimateOut(corn, 'direct', '2027-08-15', frostFree)?.date).toBe('2027-10-31');
  });

  it.each([
    ['2027-05-04', '2027-10-14'],
    ['2027-10-14', '2028-10-14'],
    ['2027-10-20', '2028-10-14'],
    ['2028-01-05', '2028-10-14'],
  ])('ends a crop that frost kills, in from %s, on %s', (from, date) => {
    expect(estimateOut(tomato, 'direct', from, seasonal)).toEqual({
      date,
      basis: 'on first frost',
    });
  });

  it('finds the first frost after a southern spring', () => {
    expect(estimateOut(tomato, 'direct', '2027-11-01', south)?.date).toBe('2028-05-10');
    expect(estimateOut(tomato, 'direct', '2028-02-01', south)?.date).toBe('2028-05-10');
  });

  it('has none for a crop that stays, one that frost kills where there is none, or one unknown', () => {
    expect(estimateOut(mint, 'direct', '2027-05-04', seasonal)).toBeUndefined();
    expect(estimateOut(tomato, 'direct', '2027-05-04', frostFree)).toBeUndefined();
    expect(estimateOut(undefined, 'direct', '2027-05-04', seasonal)).toBeUndefined();
  });

  it('has none for a picked crop with no source for how long', () => {
    const unsourced: CropTiming = { ...tomato, ends: 'picked' };
    expect(estimateOut(unsourced, 'direct', '2027-05-04', seasonal)).toBeUndefined();
  });

  it("ends a perennial that can't survive the winter at first frost", () => {
    expect(estimateOut(lavender, 'direct', '2027-05-04', seasonal)?.date).toBe('2027-10-14');
    expect(
      estimateOut(lavender, 'direct', '2027-05-04', { ...seasonal, zone: '5a' }),
    ).toBeUndefined();
  });
});

describe("a plan entry's day out of the ground", () => {
  const plan = (outDate?: string, crop = peas, climate = seasonal) =>
    planEntry(
      { id: 'e', cultivarId: 'x', cropId: 'x', ...(outDate && { outDate }) },
      { climate, year: 2027, orderLeadWeeks: 3, today: '2027-01-01', timingFor: () => crop },
    ).out;

  it('is the estimate, from its outdoor date', () => {
    expect(plan()).toEqual({
      date: '2027-06-08',
      basis: '11 weeks after sowing',
      byHand: false,
      hasEstimate: true,
    });
  });

  it('is the date set by hand, where that is after it goes in', () => {
    expect(plan('2027-06-01')).toEqual({
      date: '2027-06-01',
      basis: 'your date',
      byHand: true,
      hasEstimate: true,
    });
  });

  it.each(['2027-03-23', '2027-02-01'])('is the estimate where %s is no later than that', (day) => {
    expect(plan(day)).toMatchObject({ date: '2027-06-08', byHand: false, ignored: true });
  });

  it('has no date for a crop that stays', () => {
    expect(plan(undefined, mint)).toEqual({ byHand: false, hasEstimate: false });
    expect(plan('2027-06-01', mint)).toMatchObject({ byHand: true, hasEstimate: false });
  });

  it('is absent with no outdoor date to count from', () => {
    expect(plan(undefined, peas, frostFree)).toBeUndefined();
  });
});

describe('a date out of the ground in a plan', () => {
  const entry = { id: 'e', cultivarId: 'x', cropId: 'x', outDate: '2027-06-01' };
  const plan = { ...createPlan({ id: 'p', name: '2027 plan', year: 2027 }), entries: [entry] };

  it('is kept in a file, and refused where it is no date', () => {
    expect(validatePlan(plan).entries[0].outDate).toBe('2027-06-01');
    const bad = { ...plan, entries: [{ ...entry, outDate: '2027-02-30' }] };
    expect(() => validatePlan(bad)).toThrow();
  });

  it('is left out of a copy to a new year', () => {
    expect(copyPlanToYear(plan, 2028, () => 'q').entries[0]).not.toHaveProperty('outDate');
  });
});
