import type { ResolvedAction } from '@eric/planner';
import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatDateAndWindow,
  formatWindow,
  groupAlikePlants,
  groupByDate,
  groupByPlant,
} from './scheduleViewModel';

const ACTIONS: ResolvedAction[] = [
  {
    plantId: 'p1',
    cultivarId: 'tomato',
    actionId: 'sow',
    label: 'Sow',
    date: '2026-03-19',
    earliest: '2026-03-19',
    latest: '2026-04-02',
    conflicts: [],
  },
  {
    plantId: 'p2',
    cultivarId: 'basil',
    actionId: 'sow',
    label: 'Sow',
    date: '2026-03-19',
    earliest: '2026-03-19',
    latest: '2026-03-19',
    conflicts: [],
  },
  {
    plantId: 'p1',
    cultivarId: 'tomato',
    actionId: 'transplant',
    label: 'Transplant',
    date: '2026-05-15',
    earliest: '2026-05-15',
    latest: '2026-05-15',
    conflicts: [],
  },
];

describe('groupByDate', () => {
  it('groups actions by their date', () => {
    const groups = groupByDate(ACTIONS);
    expect(groups).toHaveLength(2);
    expect(groups[0].date).toBe('2026-03-19');
    expect(groups[0].actions).toHaveLength(2);
    expect(groups[1].date).toBe('2026-05-15');
    expect(groups[1].actions).toHaveLength(1);
  });
});

describe('groupByPlant', () => {
  it('groups actions by plantId', () => {
    const groups = groupByPlant(ACTIONS);
    expect(groups).toHaveLength(2);
    const p1 = groups.find((g) => g.plantId === 'p1')!;
    expect(p1.actions).toHaveLength(2);
    const p2 = groups.find((g) => g.plantId === 'p2')!;
    expect(p2.actions).toHaveLength(1);
  });
});

describe('groupAlikePlants', () => {
  it('makes one of the plants with the same cultivar and label, and counts them', () => {
    const basil = { cultivarId: 'basil', label: 'Basil' };
    const plants = [
      { id: 'a', ...basil },
      { id: 'b', cultivarId: 'tomato', label: 'Basil' },
      { id: 'c', ...basil },
      { id: 'd', ...basil, label: 'By the door' },
      { id: 'e', ...basil },
    ];
    expect(groupAlikePlants(plants)).toEqual([
      { id: 'a', ...basil, count: 3 },
      { id: 'b', cultivarId: 'tomato', label: 'Basil', count: 1 },
      { id: 'd', ...basil, label: 'By the door', count: 1 },
    ]);
  });

  const BASIL = { cultivarId: 'basil', label: 'Basil' };
  const counts = (plants: Parameters<typeof groupAlikePlants>[0]) =>
    groupAlikePlants(plants).map((g) => g.count);

  it('keeps two sowings of one cultivar in separate rows', () => {
    const [a, b] = ['a', 'b'].map((planEntryId) => ({ ...BASIL, planEntryId }));
    expect(counts([a, b, a])).toEqual([2, 1]);
  });

  it('keeps seedlings apart from plants in a bed', () => {
    const [planned, planted, seedling] = (['planned', 'planted', 'seedling'] as const).map(
      (stage) => ({ ...BASIL, planEntryId: 'a', stage }),
    );
    expect(counts([planned, seedling, planted, seedling, BASIL])).toEqual([2, 2, 1]);
  });
});

describe('formatDate', () => {
  it("adds the year only where it differs from the plan's", () => {
    expect(formatDate('2028-04-26', 2027)).toBe('Apr 26, 2028');
    expect(formatDate('2026-11-02', 2027)).toBe('Nov 2, 2026');
    expect(formatDate('2027-04-26', 2027)).toBe('Apr 26');
    expect(formatDate('2028-04-26')).toBe('Apr 26');
  });

  it('marks each end of a window on its own', () => {
    expect(formatWindow('2027-12-20', '2028-01-05', 2027)).toBe('Dec 20 – Jan 5, 2028');
  });
});

describe('formatWindow', () => {
  it('returns a single date when earliest === latest', () => {
    expect(formatWindow('2026-05-15', '2026-05-15')).toBe('May 15');
  });
  it('returns a range when they differ', () => {
    expect(formatWindow('2026-03-19', '2026-04-02')).toBe('Mar 19 – Apr 2');
  });
});

describe('formatDateAndWindow', () => {
  const step = (date: string, earliest: string, latest: string) =>
    formatDateAndWindow({
      plantId: 'p',
      cultivarId: 'c',
      actionId: 'a',
      label: 'A',
      date,
      earliest,
      latest,
      conflicts: [],
    });

  it('shows the window beside a date inside it', () => {
    expect(step('2026-03-26', '2026-03-19', '2026-04-02')).toBe('Mar 26 (Mar 19 – Apr 2)');
  });

  it('does not repeat a date that opens or closes its window', () => {
    expect(step('2026-03-19', '2026-03-19', '2026-04-02')).toBe('Mar 19 (to Apr 2)');
    expect(step('2026-04-02', '2026-03-19', '2026-04-02')).toBe('Apr 2 (from Mar 19)');
  });

  it('shows only the date for a one-day window, or a date outside its window', () => {
    expect(step('2026-03-19', '2026-03-19', '2026-03-19')).toBe('Mar 19');
    expect(step('2026-05-01', '2026-03-19', '2026-04-02')).toBe('May 1');
  });
});
