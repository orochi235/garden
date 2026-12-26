import { describe, expect, it } from 'vitest';
import {
  copyPlanToYear,
  createPlan,
  defaultPlanYear,
  EMPTY_CLIMATE,
  NewerPlanError,
  PlanFormatError,
  parsePlan,
  serializePlan,
  setPlanYear,
  validatePlan,
  yearForHemisphere,
} from './plan';
import type { Climate, Plan } from './types';

const climate: Climate = {
  source: 'location',
  hemisphere: 'north',
  zone: '6b',
  lastFrost: '04-20',
  firstFrost: '10-15',
  frostPattern: 'seasonal',
  placeLabel: 'DENVER WATER DEPT',
};

function samplePlan(): Plan {
  return {
    id: 'p1',
    version: 1,
    name: 'Garden 2027',
    year: 2027,
    climate: { ...climate },
    orderLeadWeeks: 5,
    entries: [
      { id: 'e1', cultivarId: 'brandywine', cropId: 'tomato', outdoorDate: '2027-05-18' },
      { id: 'e2', cultivarId: 'nantes', cropId: 'carrot', method: 'direct' },
      { id: 'e3', cultivarId: 'music', cropId: 'garlic', outdoorDate: '2028-01-05' },
    ],
  };
}

describe('defaultPlanYear', () => {
  it('turns over on Jul 1 in the north', () => {
    expect(defaultPlanYear('2027-06-30', 'north')).toBe(2027);
    expect(defaultPlanYear('2027-07-01', 'north')).toBe(2028);
  });

  it('turns over on Dec 1 in the south', () => {
    expect(defaultPlanYear('2027-11-30', 'south')).toBe(2027);
    expect(defaultPlanYear('2027-12-01', 'south')).toBe(2028);
  });
});

describe('createPlan', () => {
  it('starts empty, with a 3-week order lead and no climate', () => {
    expect(createPlan({ id: 'p1', name: 'Garden', year: 2027 })).toEqual({
      id: 'p1',
      version: 1,
      name: 'Garden',
      year: 2027,
      climate: {
        source: 'typed',
        hemisphere: 'north',
        zone: null,
        lastFrost: null,
        firstFrost: null,
        frostPattern: 'seasonal',
      },
      orderLeadWeeks: 3,
      entries: [],
    });
  });

  it('gives every plan its own climate object', () => {
    const empty = createPlan({ id: 'p1', name: 'a', year: 2027 });
    expect(empty.climate).not.toBe(EMPTY_CLIMATE);
    const given = createPlan({ id: 'p2', name: 'b', year: 2027, climate });
    expect(given.climate).toEqual(climate);
    expect(given.climate).not.toBe(climate);
  });
});

describe('setPlanYear', () => {
  const dates = (plan: Plan) => plan.entries.map((e) => e.outdoorDate);

  it('shifts overrides by the same number of years', () => {
    const plan = samplePlan();
    const moved = setPlanYear(plan, 2028);
    expect(moved.year).toBe(2028);
    expect(dates(moved)).toEqual(['2028-05-18', undefined, '2029-01-05']);
    expect(moved.entries[1]).not.toHaveProperty('outdoorDate');
    expect(moved.id).toBe('p1');
    expect(moved.name).toBe('Garden 2027');
    expect(moved.climate).not.toBe(plan.climate);
    expect(plan).toEqual(samplePlan());
  });

  it('moves 02-29 to 02-28 outside a leap year', () => {
    const plan = samplePlan();
    plan.year = 2028;
    plan.entries = [{ id: 'e1', cultivarId: 'c', cropId: 'x', outdoorDate: '2028-02-29' }];
    expect(dates(setPlanYear(plan, 2029))).toEqual(['2029-02-28']);
  });
});

describe('copyPlanToYear', () => {
  const counter = () => {
    let n = 0;
    return () => `new${++n}`;
  };

  it('copies under a new plan id with the same entry ids and no overrides, and leaves the original alone', () => {
    const plan = samplePlan();
    const copy = copyPlanToYear(plan, 2028, counter());
    expect(copy).toEqual({
      id: 'new1',
      version: 1,
      name: 'Garden 2028',
      year: 2028,
      yearChosen: true,
      climate,
      orderLeadWeeks: 5,
      entries: [
        { id: 'e1', cultivarId: 'brandywine', cropId: 'tomato' },
        { id: 'e2', cultivarId: 'nantes', cropId: 'carrot', method: 'direct' },
        { id: 'e3', cultivarId: 'music', cropId: 'garlic' },
      ],
    });
    expect(copy.entries[0]).not.toHaveProperty('outdoorDate');
    expect(copy.entries[0]).not.toBe(plan.entries[0]);
    expect(copy.climate).not.toBe(plan.climate);
    expect(plan).toEqual(samplePlan());
  });

  it('has nothing ordered', () => {
    const plan = samplePlan();
    plan.entries[1].orderedOn = '2027-02-03';
    expect(copyPlanToYear(plan, 2028, counter()).entries[1]).not.toHaveProperty('orderedOn');
  });

  it('keeps a name that does not mention the old year', () => {
    const plan = { ...samplePlan(), name: 'Back yard' };
    expect(copyPlanToYear(plan, 2028, counter()).name).toBe('Back yard');
  });
});

describe('years a saved plan cannot hold', () => {
  it.each([1000, 9999, 2027.5, Number.NaN])('refuses %s everywhere', (year) => {
    expect(() => createPlan({ id: 'p', name: 'p', year })).toThrow(PlanFormatError);
    expect(() => setPlanYear(samplePlan(), year)).toThrow(PlanFormatError);
    expect(() => copyPlanToYear(samplePlan(), year, () => 'new')).toThrow(PlanFormatError);
  });

  it.each([1001, 9998])('takes %i', (year) => {
    expect(createPlan({ id: 'p', name: 'p', year }).year).toBe(year);
  });
});

// Parsed JSON that the tests damage on purpose.
// biome-ignore lint/suspicious/noExplicitAny: it has to take any shape
type Raw = any;

describe('serializePlan and parsePlan', () => {
  const parseWith = (change: (raw: Raw) => void) => () => {
    const raw = JSON.parse(serializePlan(samplePlan()));
    change(raw);
    return parsePlan(JSON.stringify(raw));
  };

  it('round-trips', () => {
    expect(parsePlan(serializePlan(samplePlan()))).toEqual(samplePlan());
    const empty = createPlan({ id: 'p', name: '', year: 2027 });
    expect(parsePlan(serializePlan(empty))).toEqual(empty);
  });

  it('keeps the day an order was placed, and refuses one that is no day', () => {
    const read = (orderedOn: unknown) => parseWith((raw) => (raw.entries[0].orderedOn = orderedOn));
    expect(read('2027-02-03')().entries[0].orderedOn).toBe('2027-02-03');
    for (const bad of ['2027-02-30', 'soon', 20270203, null]) {
      expect(read(bad)).toThrow('entries[0].orderedOn');
    }
  });

  it('accepts 02-29 as a frost date and a zone with no letter', () => {
    const plan = parseWith((raw) => {
      raw.climate.lastFrost = '02-29';
      raw.climate.zone = '13';
    })();
    expect(plan.climate.lastFrost).toBe('02-29');
    expect(plan.climate.zone).toBe('13');
  });

  it('keeps the mark of a chosen year, and needs none', () => {
    expect(parseWith((raw) => (raw.yearChosen = true))().yearChosen).toBe(true);
    expect(parseWith(() => {})()).not.toHaveProperty('yearChosen');
  });

  // Files like these were accepted once, so a browser may hold plans made from them.
  it('gives repeated entry ids new ones, the same on every reading', () => {
    const read = parseWith((raw) => {
      raw.entries[1].id = 'e1';
      raw.entries[2].id = 'e1-2';
    });
    const { entries } = read();
    expect(entries.map((e) => e.id)).toEqual(['e1', 'e1-3', 'e1-2']);
    expect(entries.map((e) => e.cropId)).toEqual(['tomato', 'carrot', 'garlic']);
    expect(read().entries).toEqual(entries);
  });

  it.each(['frost-free', 'any-month'])(
    'counts a %s climate with a frost date as seasonal',
    (is) => {
      const { climate } = parseWith((raw) => {
        raw.climate.frostPattern = is;
        raw.climate.firstFrost = null;
      })();
      expect(climate).toMatchObject({
        frostPattern: 'seasonal',
        lastFrost: '04-20',
        firstFrost: null,
      });
    },
  );

  it.each(['frost-free', 'any-month'])('keeps a %s climate with no frost dates', (is) => {
    const { climate } = parseWith((raw) => {
      raw.climate = { ...raw.climate, frostPattern: is, lastFrost: null, firstFrost: null };
    })();
    expect(climate.frostPattern).toBe(is);
  });

  it.each([0, 26])('accepts an order lead of %i weeks', (weeks) => {
    const plan = parseWith((raw) => (raw.orderLeadWeeks = weeks))();
    expect(plan.orderLeadWeeks).toBe(weeks);
  });

  it('drops unknown extra keys', () => {
    const plan = parseWith((raw) => {
      raw.extra = 1;
      raw.climate.latitude = 39.7;
      raw.entries[0].bed = 'b1';
    })();
    expect(plan).toEqual(samplePlan());
  });

  it('rejects text that is not JSON', () => {
    expect(() => parsePlan('{"id":')).toThrow(PlanFormatError);
  });

  it('says when a plan comes from a newer version', () => {
    const newer = parseWith((raw) => (raw.version = 2));
    expect(newer).toThrow(NewerPlanError);
    expect(newer).toThrow('This plan was saved by a newer version of Garden Planner.');
  });

  it.each<[string, (raw: Raw) => void]>([
    ['a missing id', (r) => delete r.id],
    ['an empty id', (r) => (r.id = '')],
    ['version 2', (r) => (r.version = 2)],
    ['a version string', (r) => (r.version = '1')],
    ['a numeric name', (r) => (r.name = 7)],
    ['a year string', (r) => (r.year = '2027')],
    ['a fractional year', (r) => (r.year = 2027.5)],
    ['a year chosen in words', (r) => (r.yearChosen = 'yes')],
    ['a five-digit year', (r) => (r.year = 20270)],
    ['a missing climate', (r) => delete r.climate],
    ['a negative order lead', (r) => (r.orderLeadWeeks = -1)],
    ['a huge order lead', (r) => (r.orderLeadWeeks = 1e300)],
    ['a fractional order lead', (r) => (r.orderLeadWeeks = 3.5)],
    ['an order lead over 26 weeks', (r) => (r.orderLeadWeeks = 27)],
    ['a null order lead', (r) => (r.orderLeadWeeks = null)],
    ['a missing entries', (r) => delete r.entries],
    ['entries that are not a list', (r) => (r.entries = {})],
    ['a null entry', (r) => (r.entries[0] = null)],
    ['an entry without an id', (r) => delete r.entries[0].id],
    ['an entry without a cultivar', (r) => delete r.entries[0].cultivarId],
    ['an entry without a crop', (r) => delete r.entries[0].cropId],
    ['an unknown method', (r) => (r.entries[0].method = 'broadcast')],
    ['a null method', (r) => (r.entries[0].method = null)],
    ['an impossible outdoor date', (r) => (r.entries[0].outdoorDate = '2027-13-40')],
    ['Feb 29 in a common year', (r) => (r.entries[0].outdoorDate = '2027-02-29')],
    ['a loosely written outdoor date', (r) => (r.entries[0].outdoorDate = '2027-5-18')],
    ['an unknown climate source', (r) => (r.climate.source = 'guess')],
    ['an unknown hemisphere', (r) => (r.climate.hemisphere = 'east')],
    ['an unknown frost pattern', (r) => (r.climate.frostPattern = 'mild')],
    ['a numeric zone', (r) => (r.climate.zone = 6)],
    ['a malformed zone', (r) => (r.climate.zone = 'six')],
    ['a missing zone', (r) => delete r.climate.zone],
    ['a slashed last frost', (r) => (r.climate.lastFrost = '4/20')],
    ['an impossible first frost', (r) => (r.climate.firstFrost = '02-30')],
    ['a missing first frost', (r) => delete r.climate.firstFrost],
    ['a numeric place label', (r) => (r.climate.placeLabel = 4)],
  ])('rejects %s', (_, change) => {
    expect(parseWith(change)).toThrow(PlanFormatError);
  });

  it.each([null, [], 'plan', 3, undefined])('validatePlan rejects %j', (value) => {
    expect(() => validatePlan(value)).toThrow(PlanFormatError);
  });
});

describe('yearForHemisphere', () => {
  // August: the north plans next spring, the south this one.
  const TODAY = '2026-08-01';
  const of = (year: number, hemisphere: Climate['hemisphere'] = 'north') =>
    createPlan({ id: 'p', name: 'p', year, climate: { ...EMPTY_CLIMATE, hemisphere } });
  const dated = { id: 'e', cultivarId: 'carrot', cropId: 'carrot', outdoorDate: '2027-04-01' };

  it('moves a default year to the new hemisphere default, and back', () => {
    expect(yearForHemisphere(of(2027), 'south', TODAY)).toEqual({ year: 2026 });
    expect(yearForHemisphere(of(2026, 'south'), 'north', TODAY)).toEqual({ year: 2027 });
  });

  it('keeps a year marked as chosen, even the default one', () => {
    const chosen = { ...of(2027), yearChosen: true as const };
    expect(yearForHemisphere(chosen, 'south', TODAY)).toEqual({ year: 2027, yearChosen: true });
  });

  it("marks a year that isn't the old hemisphere's default as chosen", () => {
    expect(yearForHemisphere(of(2029), 'south', TODAY)).toEqual({ year: 2029, yearChosen: true });
    // The southern default, but not the northern one this plan would be on.
    expect(yearForHemisphere(of(2026), 'south', TODAY)).toEqual({ year: 2026, yearChosen: true });
  });

  it('keeps the year once a crop has a date', () => {
    const plan = { ...of(2027), entries: [dated] };
    expect(yearForHemisphere(plan, 'south', TODAY)).toEqual({ year: 2027 });
  });

  it('settles nothing while the hemisphere stays', () => {
    expect(yearForHemisphere(of(2029), 'north', TODAY)).toEqual({ year: 2029 });
  });
});
