import { describe, expect, it } from 'vitest';
import { type PlanContext, type PlannedEntry, planEntry, toSchedule } from './rules';
import type { Climate, CropTiming, MethodTiming, PlanEntry } from './types';

const tomato: CropTiming = {
  cropId: 'tomato',
  defaultMethod: 'indoors',
  ends: 'frost',
  sources: ['x'],
  methods: {
    indoors: {
      outdoor: { anchor: 'last-frost', weeks: { min: 1, ideal: 2, max: 4 } },
      weeksIndoors: { min: 6, ideal: 7, max: 8 },
    },
  },
};
const carrot: CropTiming = {
  cropId: 'carrot',
  defaultMethod: 'direct',
  ends: 'picked',
  sources: ['x'],
  methods: {
    direct: { outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: -3, max: 2 } } },
  },
};
const garlic: CropTiming = {
  cropId: 'garlic',
  defaultMethod: 'plant',
  ends: 'picked',
  sources: ['x'],
  minZone: 4,
  methods: {
    plant: {
      outdoor: { anchor: 'first-frost', weeks: { min: -2, ideal: 0, max: 4 } },
      material: 'cloves',
    },
  },
};
const quick: CropTiming = {
  ...tomato,
  cropId: 'quick',
  methods: {
    indoors: {
      outdoor: { anchor: 'last-frost', weeks: { min: 1, ideal: 2, max: 4 } },
      weeksIndoors: { min: 2, ideal: 2.5, max: 3 },
    },
  },
};

const crops: Record<string, CropTiming> = { tomato, carrot, garlic, quick };

const seasonal: Climate = {
  source: 'typed',
  hemisphere: 'north',
  zone: '6b',
  lastFrost: '04-20',
  firstFrost: '10-14',
  frostPattern: 'seasonal',
};
const frostFree: Climate = {
  ...seasonal,
  lastFrost: null,
  firstFrost: null,
  frostPattern: 'frost-free',
};
const anyMonth: Climate = { ...frostFree, frostPattern: 'any-month' };

function plan(
  cropId: string,
  entry: Partial<PlanEntry> = {},
  ctx: Partial<PlanContext> = {},
): PlannedEntry {
  return planEntry(
    { id: `e-${cropId}`, cropId, cultivarId: `${cropId}-cv`, ...entry },
    {
      climate: seasonal,
      year: 2027,
      orderLeadWeeks: 3,
      today: '2027-01-01',
      timingFor: (id) => crops[id],
      ...ctx,
    },
  );
}

/** [id, label, date, earliest, latest] */
function rows(planned: PlannedEntry): string[][] {
  return planned.steps.map((s) => [s.actionId, s.label, s.date, s.earliest, s.latest]);
}
function day(id: string, label: string, date: string): string[] {
  return [id, label, date, date, date];
}
function step(planned: PlannedEntry, id: string) {
  return planned.steps.find((s) => s.actionId === id);
}

describe('planEntry steps', () => {
  it('counts an indoor crop back from the transplant date', () => {
    const planned = plan('tomato');
    expect(planned.method).toBe('indoors');
    expect(planned.flags).toEqual([]);
    expect(rows(planned)).toEqual([
      day('order', 'Order seeds', '2027-02-23'),
      ['sow', 'Sow indoors', '2027-03-16', '2027-03-09', '2027-03-23'],
      day('harden-off', 'Harden off', '2027-04-27'),
      ['transplant', 'Transplant outdoors', '2027-05-04', '2027-04-27', '2027-05-18'],
    ]);
  });

  it('moves every earlier step with an override and keeps the outdoor window', () => {
    const planned = plan('tomato', { outdoorDate: '2027-05-18' });
    expect(planned.flags).toEqual([]);
    expect(rows(planned)).toEqual([
      day('order', 'Order seeds', '2027-03-09'),
      ['sow', 'Sow indoors', '2027-03-30', '2027-03-23', '2027-04-06'],
      day('harden-off', 'Harden off', '2027-05-11'),
      ['transplant', 'Transplant outdoors', '2027-05-18', '2027-04-27', '2027-05-18'],
    ]);
  });

  it('sows a direct crop outdoors', () => {
    expect(rows(plan('carrot'))).toEqual([
      day('order', 'Order seeds', '2027-03-09'),
      ['sow-outdoors', 'Sow outdoors', '2027-03-30', '2027-03-23', '2027-05-04'],
    ]);
  });

  it('orders and plants out a crop grown from material', () => {
    expect(rows(plan('garlic'))).toEqual([
      day('order', 'Order cloves', '2027-09-23'),
      ['plant-out', 'Plant cloves', '2027-10-14', '2027-09-30', '2027-11-11'],
    ]);
  });

  it('counts the order back from an override on a direct-sown crop', () => {
    const planned = plan('carrot', { outdoorDate: '2027-04-15' });
    expect(rows(planned)).toEqual([
      day('order', 'Order seeds', '2027-03-25'),
      ['sow-outdoors', 'Sow outdoors', '2027-04-15', '2027-03-23', '2027-05-04'],
    ]);
  });

  it('counts the order back from an override on a planted crop', () => {
    const planned = plan('garlic', { outdoorDate: '2027-10-28' });
    expect(rows(planned)).toEqual([
      day('order', 'Order cloves', '2027-10-07'),
      ['plant-out', 'Plant cloves', '2027-10-28', '2027-09-30', '2027-11-11'],
    ]);
  });

  it('names the entry and cultivar on every step', () => {
    for (const s of plan('tomato').steps) {
      expect(s).toMatchObject({ plantId: 'e-tomato', cultivarId: 'tomato-cv', conflicts: [] });
    }
  });

  it('lists the order before the sowing when both fall on one day', () => {
    const planned = plan('carrot', {}, { orderLeadWeeks: 0 });
    expect(planned.steps.map((s) => s.actionId)).toEqual(['order', 'sow-outdoors']);
  });

  it('hardens off as long as the crop says', () => {
    const indoors = tomato.methods.indoors as MethodTiming;
    const slow = { ...tomato, methods: { indoors: { ...indoors, hardenOffDays: 10 } } };
    expect(step(plan('tomato', {}, { timingFor: () => slow }), 'harden-off')).toMatchObject({
      date: '2027-04-24',
      basis: '10 days before transplant',
    });
  });

  it('rounds a part week to whole days', () => {
    expect(step(plan('quick'), 'sow')).toMatchObject({
      date: '2027-04-16',
      basis: '18 days before transplant',
    });
  });

  it('marks only the steps before today as past', () => {
    const planned = plan('tomato', {}, { today: '2027-03-20' });
    expect(planned.steps.map((s) => s.past)).toEqual([true, true, false, false]);
  });

  it('does not mark a step dated today as past', () => {
    const planned = plan('tomato', {}, { today: '2027-02-23' });
    expect(step(planned, 'order')?.past).toBe(false);
  });

  it('falls back to the default method when the crop lacks the chosen one', () => {
    const planned = plan('tomato', { method: 'direct' });
    expect(planned.method).toBe('indoors');
    expect(planned.steps).toHaveLength(4);
  });
});

describe('planEntry past orders', () => {
  const order = (planned: PlannedEntry) => planned.steps[0];

  // Seeds ordered for Feb 23 go into a sowing dated Mar 16 that can be as late as Mar 23.
  it.each([
    ['2027-02-23', false],
    ['2027-02-24', true],
    ['2027-03-23', true],
    ['2027-03-24', false],
  ])('on %s says the tomato order is overdue: %s', (today, overdue) => {
    expect(order(plan('tomato', {}, { today })).overdue).toBe(overdue);
  });

  // A sowing dated after its window can still be done up to that date.
  it.each([
    ['2027-06-01', true],
    ['2027-06-02', false],
  ])('on %s says the order for a late carrot is overdue: %s', (today, overdue) => {
    const planned = plan('carrot', { outdoorDate: '2027-06-01' }, { today });
    expect(order(planned).overdue).toBe(overdue);
  });

  it('calls an order that has been placed no longer overdue', () => {
    const planned = plan('tomato', { orderedOn: '2027-03-01' }, { today: '2027-03-10' });
    expect(order(planned)).toMatchObject({ past: true, overdue: false });
  });

  it('calls no other step overdue', () => {
    const planned = plan('tomato', {}, { today: '2027-03-10' });
    expect(planned.steps.slice(1).map((s) => s.overdue)).toEqual([false, false, false]);
  });
});

describe('planEntry ideal date', () => {
  it('has one where there is a frost date to count from', () => {
    expect(plan('tomato').hasIdealDate).toBe(true);
    expect(plan('tomato', { outdoorDate: '2027-06-01' }).hasIdealDate).toBe(true);
  });

  it('has none without the frost date, or without timing', () => {
    expect(plan('tomato', {}, { climate: frostFree }).hasIdealDate).toBe(false);
    const dated = plan('tomato', { outdoorDate: '2027-06-01' }, { climate: frostFree });
    expect(dated.hasIdealDate).toBe(false);
    expect(plan('unknown').hasIdealDate).toBe(false);
  });
});

describe('planEntry midpoint ideals', () => {
  const vague: CropTiming = {
    ...tomato,
    cropId: 'vague',
    methods: {
      indoors: {
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: 0, ideal: 1, max: 2, idealIsMidpoint: true },
        },
        weeksIndoors: { min: 6, ideal: 7, max: 8, idealIsMidpoint: true },
      },
      direct: { outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 1, max: 1 } } },
    },
  };
  const marked = (entry: Partial<PlanEntry> = {}, ctx: Partial<PlanContext> = {}) =>
    plan('vague', entry, { timingFor: () => vague, ...ctx })
      .steps.filter((s) => s.midpoint)
      .map((s) => s.actionId);

  it('marks the sowing indoors and the outdoor step', () => {
    expect(marked()).toEqual(['sow', 'transplant']);
  });

  it('keeps only the sowing marked once the outdoor date is set by hand', () => {
    expect(marked({ outdoorDate: '2027-06-01' })).toEqual(['sow']);
    expect(marked({ outdoorDate: '2027-06-01' }, { climate: frostFree })).toEqual(['sow']);
  });

  it('goes by the method in use', () => {
    expect(marked({ method: 'direct' })).toEqual([]);
  });

  it('marks nothing where a source names the ideal', () => {
    expect(plan('tomato').steps.some((s) => s.midpoint)).toBe(false);
  });
});

describe('planEntry flags', () => {
  it('asks for a date where there is no frost date', () => {
    const planned = plan('tomato', {}, { climate: frostFree });
    expect(planned.flags).toEqual(['needs-date']);
    expect(planned.method).toBe('indoors');
    expect(planned.steps).toEqual([]);
  });

  it('plans from an override where there is no frost date, with no window', () => {
    const planned = plan('tomato', { outdoorDate: '2027-06-01' }, { climate: frostFree });
    expect(planned.flags).toEqual([]);
    expect(planned.steps).toHaveLength(4);
    expect(step(planned, 'transplant')).toMatchObject({
      date: '2027-06-01',
      earliest: '2027-06-01',
      latest: '2027-06-01',
    });
  });

  it('flags a climate that can freeze in any month, with or without an override', () => {
    expect(plan('tomato', {}, { climate: anyMonth }).flags).toEqual([
      'frost-any-month',
      'needs-date',
    ]);
    expect(plan('tomato', { outdoorDate: '2027-06-01' }, { climate: anyMonth }).flags).toEqual([
      'frost-any-month',
    ]);
  });

  it.each([
    ['3b', ['not-hardy']],
    ['4a', []],
    [null, []],
  ])('judges garlic hardiness in zone %s', (zone, flags) => {
    expect(plan('garlic', {}, { climate: { ...seasonal, zone } }).flags).toEqual(flags);
  });

  it.each([
    ['a seasonal', seasonal],
    ['a frost-free', frostFree],
  ])('treats an indoor record with no weeksIndoors as no timing in %s climate', (_, climate) => {
    const { weeksIndoors: _weeks, ...indoors } = tomato.methods.indoors as MethodTiming;
    const broken = { ...tomato, methods: { indoors } };
    const planned = plan('tomato', {}, { climate, timingFor: () => broken });
    expect(planned).toMatchObject({ method: null, steps: [], flags: ['no-timing'] });
  });

  it('has no timing for a crop whose default method has none, unless the entry names another', () => {
    const { methods } = carrot;
    const broken: CropTiming = { ...carrot, defaultMethod: 'plant', methods };
    const timingFor = () => broken;
    expect(plan('carrot', {}, { timingFor })).toMatchObject({
      method: null,
      steps: [],
      flags: ['no-timing'],
    });
    expect(plan('carrot', { method: 'direct' }, { timingFor }).method).toBe('direct');
  });

  it('flags a crop with no timing record', () => {
    const planned = plan('mystery');
    expect(planned).toMatchObject({ method: null, steps: [], flags: ['no-timing'] });
  });
});

describe('planEntry window flags', () => {
  // Tomato counts from last frost (April 27 to May 18), garlic from first (September 30 to
  // November 11).
  it.each([
    ['tomato', '2027-04-26', ['outside-window']],
    ['tomato', '2027-04-27', []],
    ['tomato', '2027-05-18', []],
    ['tomato', '2027-05-19', ['after-window']],
    ['garlic', '2027-09-29', ['outside-window']],
    ['garlic', '2027-09-30', []],
    ['garlic', '2027-11-11', []],
    ['garlic', '2027-11-12', ['outside-window']],
  ])('flags %s on %s as %j', (cropId, outdoorDate, flags) => {
    expect(plan(cropId, { outdoorDate }).flags).toEqual(flags);
  });

  it.each(['tomato', 'garlic'])('gives %s no window flag with no frost date', (cropId) => {
    for (const outdoorDate of ['2027-01-01', '2027-12-31']) {
      expect(plan(cropId, { outdoorDate }, { climate: frostFree }).flags).toEqual([]);
    }
  });

  it('keeps the window where the gardener moves the date out of it', () => {
    expect(step(plan('tomato', { outdoorDate: '2027-06-01' }), 'transplant')).toMatchObject({
      date: '2027-06-01',
      earliest: '2027-04-27',
      latest: '2027-05-18',
    });
  });
});

describe('planEntry basis', () => {
  it('says how each indoor step was counted', () => {
    expect(plan('tomato').steps.map((s) => s.basis)).toEqual([
      '3 weeks before sowing',
      '7 weeks before transplant',
      '1 week before transplant',
      '2 weeks after last frost',
    ]);
  });

  it('counts direct and planted crops from their own steps', () => {
    expect(plan('carrot').steps.map((s) => s.basis)).toEqual([
      '3 weeks before sowing',
      '3 weeks before last frost',
    ]);
    expect(plan('garlic').steps.map((s) => s.basis)).toEqual([
      '3 weeks before planting',
      'on first frost',
    ]);
  });

  it('credits an overridden outdoor date to the person', () => {
    const planned = plan('tomato', { outdoorDate: '2027-05-18' });
    expect(step(planned, 'transplant')?.basis).toBe('your date');
  });
});

describe('planEntry labels', () => {
  it.each([undefined, ''])('calls a planted crop with the material %j seeds', (material) => {
    const { outdoor } = garlic.methods.plant as MethodTiming;
    const bare = { ...garlic, methods: { plant: { outdoor, material } } };
    const planned = plan('garlic', {}, { timingFor: () => bare });
    expect(planned.steps.map((s) => s.label)).toEqual(['Order seeds', 'Plant seeds']);
  });
});

describe('toSchedule', () => {
  it('orders ids by code unit, as the engine does', () => {
    const ids = ['b', 'B', 'a', 'é', 'Z'];
    const { actions } = toSchedule(ids.map((id) => plan('carrot', { id })));
    const orders = actions.filter((s) => s.actionId === 'order');
    expect(orders.map((s) => s.plantId)).toEqual(['B', 'Z', 'a', 'b', 'é']);
  });

  it('merges every step by date, then by entry id', () => {
    const schedule = toSchedule([
      plan('carrot', { id: 'b' }),
      plan('carrot', { id: 'a' }),
      plan('tomato', { id: 'c' }),
    ]);
    expect(schedule.warnings).toEqual([]);
    expect(schedule.actions.map((s) => `${s.date} ${s.plantId} ${s.actionId}`)).toEqual([
      '2027-02-23 c order',
      '2027-03-09 a order',
      '2027-03-09 b order',
      '2027-03-16 c sow',
      '2027-03-30 a sow-outdoors',
      '2027-03-30 b sow-outdoors',
      '2027-04-27 c harden-off',
      '2027-05-04 c transplant',
    ]);
  });
});
