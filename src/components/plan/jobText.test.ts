import { type Climate, createPlan, EMPTY_CLIMATE, type PlanEntry } from '@eric/planner';
import { describe, expect, it } from 'vitest';
import { type DueJob, dueJobs } from '../../model/dueJobs';
import type { Placement } from '../../model/placements';
import type { PlantRef } from '../../model/planLinks';
import {
  describePlacements,
  jobNotes,
  jobParts,
  jobText,
  jobTexts,
  sowingNames,
  whenText,
} from './jobText';

const FROSTS: Climate = { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' };
const TOMATO: PlanEntry = { id: 't1', cultivarId: 'tomato', cropId: 'tomato' };
const EARLY: PlanEntry = { ...TOMATO, outdoorDate: '2027-05-01' };
const LATE: PlanEntry = { ...TOMATO, id: 't2', outdoorDate: '2027-05-02' };
const CARROT: PlanEntry = { id: 'c', cultivarId: 'carrot', cropId: 'carrot' };

const planOf = (entries: PlanEntry[], climate = FROSTS) => ({
  ...createPlan({ id: 'p', name: 'Test', year: 2027 }),
  climate,
  entries,
});

const job = (when: DueJob['when'], label = 'Transplant outdoors'): DueJob => ({
  key: 'k',
  seedlingIds: [],
  entryId: 't1',
  cultivarId: 'tomato',
  actionId: 'transplant',
  label,
  date: '2027-05-04',
  count: 1,
  when,
});

const WORDS: [DueJob, string, string, string][] = [
  [job({ kind: 'on', date: '2027-05-04' }), '2027-05-04', 'May 4', 'Transplant outdoors May 4'],
  [
    job({ kind: 'by', date: '2027-05-18' }),
    'by 2027-05-18',
    'by May 18',
    'Transplant outdoors by May 18',
  ],
  [
    job({ kind: 'before-transplant' }, 'Harden off'),
    'before transplanting',
    'before transplanting',
    'Harden off before transplanting',
  ],
  [job({ kind: 'order-now' }, 'Order seeds'), 'now', '', 'Order now'],
];

describe('one job', () => {
  it.each(WORDS)('is worded by when it is due: %#', (due, iso, when, text) => {
    expect(whenText(due.when, (date) => date)).toBe(iso);
    expect(jobParts(due, 2027).when).toBe(when);
    expect(jobText(due, 2027)).toBe(text);
  });

  it("gives the year of a date outside the plan's", () => {
    expect(jobText(job({ kind: 'on', date: '2028-05-04' }), 2027)).toBe(
      'Transplant outdoors May 4, 2028',
    );
  });
});

describe('two sowings of one cultivar', () => {
  it('have their next jobs told apart by date, and then by number', () => {
    const texts = (entries: PlanEntry[], today: string, climate?: Climate) => [
      ...jobTexts(planOf(entries, climate), [], today).values(),
    ];
    expect(texts([EARLY, LATE, CARROT], '2027-03-01').slice(0, 2)).toEqual([
      'Order now · outdoors May 1',
      'Order now · outdoors May 2',
    ]);
    expect(texts([TOMATO, { ...TOMATO, id: 't2' }], '2027-01-01')).toEqual([
      'Order seeds Feb 16 · sowing 1 of 2',
      'Order seeds Feb 16 · sowing 2 of 2',
    ]);
    expect(texts([TOMATO], '2027-01-01', EMPTY_CLIMATE)).toEqual(['']);
  });

  it('are named by date where nothing is due, so that none reads as a job', () => {
    const SAME = { ...EARLY, id: 't3' };
    expect([...jobTexts(planOf([EARLY, LATE, CARROT]), [], '2027-12-01').values()]).toEqual([
      'May 1 sowing',
      'May 2 sowing',
      '',
    ]);
    expect([...jobTexts(planOf([EARLY, SAME, LATE]), [], '2027-12-01').values()]).toEqual([
      'May 1 · sowing 1 of 3',
      'May 1 · sowing 2 of 3',
      'May 2 sowing',
    ]);
  });

  it('have their jobs in a list told apart, even when only one is listed', () => {
    const plan = planOf([EARLY, LATE, CARROT]);
    const plant = (id: string, cultivarId: string, planEntryId: string): PlantRef => ({
      id,
      cultivarId,
      stage: 'planned',
      parentId: 'bed',
      planEntryId,
    });
    const notesFor = (plants: PlantRef[], today: string) => {
      const { jobs } = dueJobs(plants, plants, plan, today);
      return jobNotes(jobs, plan, today);
    };
    const late = plant('a', 'tomato', 't2');
    const notes = notesFor([late, plant('b', 'carrot', 'c')], '2027-03-20');
    expect(notes.get('entry:t2:order')).toBe('outdoors May 2');
    // It has a date, and nothing else in the list reads the same.
    expect(notes.get('entry:t2:transplant')).toBe('');
    // The only sowing of its cultivar.
    expect([...notes].filter(([key, note]) => key.startsWith('entry:c') && note)).toEqual([]);

    const both = notesFor([plant('c', 'tomato', 't1'), late], '2027-05-03');
    expect(both.get('entry:t1:transplant')).toBe('outdoors May 1');
    expect(both.get('entry:t2:transplant')).toBe('outdoors May 2');
  });

  it('are named by their outdoor step, and by number where that is the same', () => {
    const names = (entries: PlanEntry[], climate?: Climate) => [
      ...sowingNames('tomato', planOf(entries, climate), '2027-01-01').values(),
    ];
    expect(names([TOMATO, CARROT, LATE])).toEqual([
      'Transplant outdoors May 4',
      'Transplant outdoors May 2',
    ]);
    expect(names([TOMATO, { ...TOMATO, id: 't3' }, LATE])).toEqual([
      'Sowing 1 of 3 · Transplant outdoors May 4',
      'Sowing 2 of 3 · Transplant outdoors May 4',
      'Transplant outdoors May 2',
    ]);
    expect(names([TOMATO, LATE], EMPTY_CLIMATE)).toEqual(['No date', 'Transplant outdoors May 2']);
  });
});

describe('describePlacements', () => {
  const at = (label: string, stage: Placement['stage'], count: number): Placement => ({
    parentId: label,
    label,
    stage,
    plantIds: Array.from({ length: count }, (_, i) => `${label}-${i}`),
  });

  it('puts seedlings first, and the rest in the order given', () => {
    expect(
      describePlacements([
        at('Raised Bed 2', 'planned', 4),
        at('Pot', 'planted', 2),
        at('Tray 1', 'seedling', 12),
      ]),
    ).toBe('12 in Tray 1 · 4 planned in Raised Bed 2 · 2 planted in Pot');
  });

  it('says when there are none', () => {
    expect(describePlacements([])).toBe('not placed');
  });
});
