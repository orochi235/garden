import { describe, expect, it } from 'vitest';
import { planEntry } from '../rules';
import type { Climate, CropTiming, Method, Range } from '../types';
import { FLOWERS } from './flowers';
import { FRUITS } from './fruits';
import { GREENS } from './greens';
import { HERBS } from './herbs';
import { CROP_TIMING, HARVEST_GAPS, TIMING_GAPS, timingFor } from './index';
import { LEGUMES } from './legumes';
import { ROOT_VEGETABLES } from './root-vegetables';
import { SQUASH } from './squash';
import { VEGETABLES } from './vegetables';

const records = Object.entries(CROP_TIMING);
const methodsOf = (crop: CropTiming) => Object.values(crop.methods);

function expectOrdered({ min, ideal, max, idealIsMidpoint }: Range) {
  expect(min).toBeLessThanOrEqual(ideal);
  expect(ideal).toBeLessThanOrEqual(max);
  if (idealIsMidpoint) expect(ideal).toBeCloseTo((min + max) / 2, 10);
}

describe.each(records)('timing record %s', (key, crop) => {
  it('is keyed by its species or one of its cultivars', () => {
    expect(key === crop.cropId || key.startsWith(`${crop.cropId}.`)).toBe(true);
  });

  it('has its default method', () => {
    expect(crop.methods[crop.defaultMethod]).toBeDefined();
  });

  it('has ordered ranges', () => {
    for (const method of methodsOf(crop)) {
      expectOrdered(method.outdoor.weeks);
      if (method.weeksIndoors) expectOrdered(method.weeksIndoors);
      if (method.picking) {
        expectOrdered(method.picking.first);
        expectOrdered(method.picking.lasts);
      }
    }
  });

  it('says how it ends', () => {
    expect(['picked', 'frost', 'stays']).toContain(crop.ends);
    if (crop.frostTender) expect(crop.ends).toBe('picked');
  });

  it('has days to and of picking for each way to start it, if it is picked and done', () => {
    const numbered = methodsOf(crop).filter((method) => method.picking).length;
    if (crop.ends !== 'picked') expect(numbered).toBe(0);
    else if (!(key in HARVEST_GAPS)) expect(numbered).toBe(methodsOf(crop).length);
  });

  it('has what each method needs', () => {
    if (crop.methods.indoors) expect(crop.methods.indoors.weeksIndoors).toBeDefined();
    if (crop.methods.plant) expect(crop.methods.plant.material).toBeTruthy();
  });

  it('cites https sources', () => {
    expect(crop.sources.length).toBeGreaterThan(0);
    for (const url of crop.sources) expect(url).toMatch(/^https:\/\//);
  });
});

// CROP_TIMING spreads these together, so a repeated id would silently keep only the last.
it('has no crop id in more than one category file', () => {
  const ids = [
    VEGETABLES,
    GREENS,
    FRUITS,
    SQUASH,
    ROOT_VEGETABLES,
    LEGUMES,
    HERBS,
    FLOWERS,
  ].flatMap((table) => Object.keys(table));
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
});

it('lists no id as both timed and missing', () => {
  expect(Object.keys(TIMING_GAPS).filter((id) => Object.hasOwn(CROP_TIMING, id))).toEqual([]);
});

it('lists a harvest gap only for a picked crop with a number missing', () => {
  for (const id of Object.keys(HARVEST_GAPS)) {
    const crop = CROP_TIMING[id];
    expect(crop?.ends, id).toBe('picked');
    expect(
      methodsOf(crop).some(({ picking }) => !picking || picking.lasts.max === 0),
      id,
    ).toBe(true);
  }
});

describe('timingFor', () => {
  it('gives a cultivar its species timing', () => {
    expect(timingFor('tomato', 'tomato.roma')).toBe(CROP_TIMING.tomato);
  });

  it('prefers the cultivar override', () => {
    const override = { ...CROP_TIMING.tomato };
    CROP_TIMING['tomato.test'] = override;
    try {
      expect(timingFor('tomato', 'tomato.test')).toBe(override);
    } finally {
      delete CROP_TIMING['tomato.test'];
    }
  });

  it.each(['nothing', 'constructor', 'toString', '__proto__'])('has no timing for %s', (id) => {
    expect(timingFor(id, id)).toBeUndefined();
  });
});

const climate: Climate = {
  source: 'typed',
  hemisphere: 'north',
  zone: '6b',
  lastFrost: '04-20',
  firstFrost: '10-14',
  frostPattern: 'seasonal',
};

// Worked out by hand. Each row is [step, date, earliest, latest], with a 3 week order lead.
const byHand: [string, Method | undefined, string[][]][] = [
  [
    'tomato',
    undefined,
    [
      ['order', '2027-02-16', '2027-02-16', '2027-02-16'],
      // 8, 10, and 4 weeks before the May 4 transplant.
      ['sow', '2027-03-09', '2027-02-23', '2027-04-06'],
      ['harden-off', '2027-04-27', '2027-04-27', '2027-04-27'],
      ['transplant', '2027-05-04', '2027-04-20', '2027-05-08'],
    ],
  ],
  [
    'tomato',
    'direct',
    [
      ['order', '2027-04-02', '2027-04-02', '2027-04-02'],
      // 0 is April 20 itself, 3/7 of a week is 3 days after, and 18/7 is 18 days after.
      ['sow-outdoors', '2027-04-23', '2027-04-20', '2027-05-08'],
    ],
  ],
  [
    'carrot',
    undefined,
    [
      ['order', '2027-03-16', '2027-03-16', '2027-03-16'],
      ['sow-outdoors', '2027-04-06', '2027-03-09', '2027-04-23'],
    ],
  ],
  [
    'garlic',
    undefined,
    [
      ['order', '2027-09-30', '2027-09-30', '2027-09-30'],
      ['plant-out', '2027-10-21', '2027-08-19', '2027-10-28'],
    ],
  ],
  [
    'potato',
    undefined,
    [
      ['order', '2027-03-16', '2027-03-16', '2027-03-16'],
      ['plant-out', '2027-04-06', '2027-03-09', '2027-04-20'],
    ],
  ],
  [
    'asparagus',
    undefined,
    [
      ['order', '2027-03-02', '2027-03-02', '2027-03-02'],
      // 4 weeks before April 20, inside 6 to 3 weeks before.
      ['plant-out', '2027-03-23', '2027-03-09', '2027-03-30'],
    ],
  ],
  [
    'brussels-sprouts',
    undefined,
    [
      ['order', '2027-05-14', '2027-05-14', '2027-05-14'],
      // 6, 8, and 4 weeks before the July 16 transplant.
      ['sow', '2027-06-04', '2027-05-21', '2027-06-18'],
      ['harden-off', '2027-07-09', '2027-07-09', '2027-07-09'],
      // 90, 100, and 70 days before October 14.
      ['transplant', '2027-07-16', '2027-07-06', '2027-08-05'],
    ],
  ],
  [
    'fennel-bulb',
    'indoors',
    [
      ['order', '2027-03-02', '2027-03-02', '2027-03-02'],
      // 8 weeks before the May 18 transplant, the most any source gives, and as late as 6.
      ['sow', '2027-03-23', '2027-03-23', '2027-04-06'],
      ['harden-off', '2027-05-11', '2027-05-11', '2027-05-11'],
      ['transplant', '2027-05-18', '2027-05-18', '2027-05-18'],
    ],
  ],
  // Seedlings have no method, since no source numbers their weeks indoors, so asking for indoors
  // gives crowns.
  [
    'asparagus',
    'indoors',
    [
      ['order', '2027-03-02', '2027-03-02', '2027-03-02'],
      ['plant-out', '2027-03-23', '2027-03-09', '2027-03-30'],
    ],
  ],
];

describe.each(byHand)('%s %s dates', (cropId, method, rows) => {
  it('match the hand-worked ones', () => {
    const planned = planEntry(
      { id: 'e1', cultivarId: cropId, cropId, method },
      { climate, year: 2027, orderLeadWeeks: 3, today: '2027-01-01', timingFor },
    );
    expect(planned.flags).toEqual([]);
    expect(planned.steps.map((s) => [s.actionId, s.date, s.earliest, s.latest])).toEqual(rows);
  });
});

it.each([
  ['2b', ['not-hardy']],
  ['3a', []],
])('flags asparagus in zone %s as %j', (zone, flags) => {
  const planned = planEntry(
    { id: 'e1', cultivarId: 'asparagus', cropId: 'asparagus' },
    {
      climate: { ...climate, zone },
      year: 2027,
      orderLeadWeeks: 3,
      today: '2027-01-01',
      timingFor,
    },
  );
  expect(planned.flags).toEqual(flags);
});
