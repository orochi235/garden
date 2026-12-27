import { EMPTY_CLIMATE, type Plan, type PlanEntry } from '@eric/planner';
import { expect, it } from 'vitest';
import { withKnownEndings } from '../testing/knownEndings';
import { clashesIn, readyToPlant } from './bedClashes';
import { groundTimes } from './groundTime';
import {
  createGarden,
  createPlanting,
  createStructure,
  type Garden,
  type Planting,
  type Structure,
} from './types';

withKnownEndings();

const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 8, length: 4 });
const entry = (id: string, cropId: string, dates: Partial<PlanEntry> = {}): PlanEntry => ({
  id,
  cultivarId: cropId,
  cropId,
  ...dates,
});
const plan = (...entries: PlanEntry[]): Plan => ({
  id: 'p',
  version: 1,
  name: '',
  year: 2027,
  climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' },
  orderLeadWeeks: 3,
  entries,
});
/** Peas in from Mar 23 to about Jun 8, and tomatoes from May 4 to about Oct 14. */
const PEAS = entry('peas', 'peas', { outdoorDate: '2027-03-23' });
const TOMATO = entry('tomato', 'tomato', { outdoorDate: '2027-05-04' });
const LATE_TOMATO = { ...TOMATO, outdoorDate: '2027-06-08' };
const TOGETHER = plan(PEAS, TOMATO);
const IN_TURN = plan(PEAS, LATE_TOMATO);

const at = (id: string, cultivarId: string, x: number, fields: Partial<Planting> = {}) => ({
  ...createPlanting({ parentId: bed.id, cultivarId, x, y: 2 }),
  id,
  ...fields,
});
const garden = (plantings: Planting[], parent: Structure = bed): Garden => ({
  ...createGarden({ name: '', widthFt: 20, lengthFt: 20 }),
  structures: [parent],
  plantings,
});

const clashes = (g: Garden, p: Plan | null, today: string) =>
  clashesIn(bed.id, g, groundTimes(g, p, today), p, today);
const ready = (g: Garden, p: Plan | null, today: string) =>
  readyToPlant(bed.id, g, groundTimes(g, p, today), p, today);

const JAN = '2027-01-01';

it('gives one line for two sowings, with the days they share', () => {
  const g = garden([
    at('t', 'tomato', 2),
    at('p1', 'peas', 1.8),
    at('p2', 'peas', 2.2),
    at('clear', 'peas', 6),
  ]);
  expect(clashes(g, TOGETHER, JAN)).toEqual([
    {
      names: ['Peas', 'Tomato'],
      plantIds: ['t', 'p1', 'p2'],
      from: '2027-05-04',
      to: '2027-06-08',
      estimated: true,
    },
  ]);
});

it('counts footprints, and not spacing', () => {
  const near = (x: number) => garden([at('a', 'tomato', 1), at('b', 'kale', x)]);
  const both = plan(entry('kale', 'kale'), TOMATO);
  const size = (g: Garden) => clashes(g, both, JAN).length;
  expect(size(near(1.4))).toBe(1);
  // Tomatoes want 2 ft each, and are 1 ft wide.
  expect(size(near(2.2))).toBe(0);
});

it('looks at one bed, whatever its layout', () => {
  const plants = [at('t', 'tomato', 2), at('p', 'peas', 2)];
  for (const layout of [null, { type: 'grid', cellSizeFt: 1 } as const]) {
    expect(clashes(garden(plants, { ...bed, layout }), TOGETHER, JAN)).toHaveLength(1);
  }
  const elsewhere = garden(plants.map((p) => ({ ...p, parentId: 'other' })));
  expect(clashes(elsewhere, TOGETHER, JAN)).toEqual([]);
});

it('lists the soonest first', () => {
  const kale = entry('kale', 'kale', { outdoorDate: '2027-04-01' });
  const g = garden([at('t', 'tomato', 2), at('p', 'peas', 2), at('k', 'kale', 2)]);
  expect(clashes(g, plan(PEAS, TOMATO, kale), JAN).map((c) => [c.names, c.from])).toEqual([
    [['Peas', 'Kale'], '2027-04-01'],
    [['Peas', 'Tomato'], '2027-05-04'],
    [['Kale', 'Tomato'], '2027-05-04'],
  ]);
});

it('leaves out days that only touch, and what is past', () => {
  const g = garden([at('t', 'tomato', 2), at('p', 'peas', 2)]);
  expect(clashes(g, IN_TURN, JAN)).toEqual([]);
  expect(clashes(g, TOGETHER, '2027-06-07')).toHaveLength(1);
  expect(clashes(g, TOGETHER, '2027-06-08')).toEqual([]);
});

it('says when the end is the gardener’s own date, and when nothing dates it', () => {
  const g = garden([at('t', 'tomato', 2), at('p', 'peas', 2)]);
  const byHand = plan({ ...PEAS, outDate: '2027-06-01' }, TOMATO);
  expect(clashes(g, byHand, JAN)[0]).toMatchObject({ to: '2027-06-01', estimated: false });
  expect(clashes(g, null, JAN)).toMatchObject([
    { names: ['Tomato', 'Peas'], from: null, to: null, estimated: false },
  ]);
});

it('tells two sowings of one crop apart, and says nothing of two plants in one', () => {
  const [a, b] = [entry('a', 'peas'), entry('b', 'peas', { outdoorDate: '2027-05-01' })];
  const two = (one: string, other: string) =>
    garden([at('1', 'peas', 2, { planEntryId: one }), at('2', 'peas', 2, { planEntryId: other })]);
  expect(clashes(two('a', 'b'), plan(a, b), JAN)).toMatchObject([{ names: ['Peas', 'Peas'] }]);
  expect(clashes(two('a', 'a'), plan(a, b), JAN)).toEqual([]);
});

it('offers to finish the first once it is planted and the day of the other has come', () => {
  const peas = (plantedOn?: string) => [at('p', 'peas', 2, { plantedOn }), at('t', 'tomato', 2)];
  const finish = (plants: Planting[], today: string) =>
    clashes(garden(plants), TOGETHER, today)[0]?.finish;
  const done = { name: 'Peas', plantIds: ['p'] };
  expect(finish(peas('2027-03-23'), '2027-05-04')).toEqual(done);
  expect(finish(peas('2027-03-23'), '2027-05-03')).toBeUndefined();
  expect(finish(peas(), '2027-05-04')).toBeUndefined();
  // The tomato may be in already, too.
  const both = [
    at('p', 'peas', 2, { plantedOn: '2027-03-23' }),
    at('t', 'tomato', 2, { plantedOn: '2027-05-02' }),
  ];
  expect(finish(both, '2027-05-03')).toEqual(done);
});

it('gives each place to the crop whose turn it is', () => {
  const g = garden([at('t', 'tomato', 2), at('p', 'peas', 2), at('alone', 'tomato', 6)]);
  // Nothing is in yet, so the first to go in, and the tomato that waits for nothing.
  expect(ready(g, IN_TURN, '2027-03-01')).toEqual(['p', 'alone']);
  expect(ready(g, IN_TURN, '2027-06-07')).toEqual(['p', 'alone']);
  expect(ready(g, IN_TURN, '2027-06-10')).toEqual(['t', 'alone']);
});

it('leaves out a place that a planted crop still holds', () => {
  const stands = (outOn?: string) =>
    garden([at('t', 'tomato', 2), at('p', 'peas', 2, { plantedOn: '2027-04-10', outOn })]);
  expect(ready(stands(), IN_TURN, '2027-06-10')).toEqual([]);
  expect(ready(stands('2027-06-09'), IN_TURN, '2027-06-10')).toEqual(['t']);
});

it('takes a third crop only after the second, though the first is done', () => {
  const garlic = entry('garlic', 'garlic', { outdoorDate: '2027-10-20' });
  const g = garden([at('g', 'garlic', 2), at('t', 'tomato', 2), at('p', 'peas', 2)]);
  const three = plan(PEAS, LATE_TOMATO, garlic);
  expect(ready(g, three, '2027-03-01')).toEqual(['p']);
  expect(ready(g, three, '2027-07-01')).toEqual(['t']);
  expect(ready(g, three, '2027-10-16')).toEqual(['g']);
});

it('marks all where nothing takes turns, as with no dates, and plants of one sowing', () => {
  const g = garden([at('t', 'tomato', 2), at('p', 'peas', 2)]);
  expect(ready(g, null, JAN)).toEqual(['t', 'p']);
  const crowded = garden([at('1', 'peas', 2, { plantedOn: '2027-03-23' }), at('2', 'peas', 2)]);
  expect(ready(crowded, IN_TURN, '2027-04-01')).toEqual(['2']);
  // One that is linked to the sowing and one that only shares its variety are of one sowing.
  const linked = garden([
    at('1', 'peas', 2, { plantedOn: '2027-03-23', planEntryId: PEAS.id }),
    at('2', 'peas', 2),
  ]);
  expect(ready(linked, IN_TURN, '2027-04-01')).toEqual(['2']);
});
