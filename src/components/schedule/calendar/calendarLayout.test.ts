import type { ResolvedAction } from '@eric/planner';
import { describe, expect, it } from 'vitest';
import { barSpan, layoutMonth, MAX_LANES, monthsCoveringActions } from './calendarLayout';

function mkAction(partial: Partial<ResolvedAction>): ResolvedAction {
  return {
    plantId: partial.plantId ?? 'p1',
    cultivarId: partial.cultivarId ?? 'tomato.brandywine',
    actionId: partial.actionId ?? 'sow',
    label: partial.label ?? 'Sow indoors',
    date: partial.date ?? partial.earliest ?? '2026-05-10',
    earliest: partial.earliest ?? '2026-05-10',
    latest: partial.latest ?? partial.earliest ?? '2026-05-10',
    conflicts: partial.conflicts ?? [],
  };
}

describe('layoutMonth', () => {
  it('always returns 6 weeks of 7 days', () => {
    const m = layoutMonth(2026, 4, [], '2026-05-15'); // May 2026 (28-day February-less month)
    expect(m.weeks.length).toBe(6);
    for (const row of m.weeks) expect(row.days.length).toBe(7);
  });

  it('flags inMonth correctly for padding days', () => {
    const m = layoutMonth(2026, 4, [], '2026-05-15');
    // May 1 2026 is a Friday; Sun→Thu before it are April pad days
    expect(m.weeks[0].days[0].inMonth).toBe(false); // Apr 26 Sun
    expect(m.weeks[0].days[5].inMonth).toBe(true); // May 1 Fri
    expect(m.weeks[0].days[5].date).toBe('2026-05-01');
  });

  /** Each part drawn, as [week, first weekday, last weekday, lane, goes on left, goes on right]. */
  const parts = (m: ReturnType<typeof layoutMonth>, action?: ResolvedAction) =>
    m.weeks.flatMap(({ segments }, week) =>
      segments
        .filter((s) => !action || s.action === action)
        .map((s) => [week, s.first, s.last, s.lane, s.continuationLeft, s.continuationRight]),
    );

  it('draws a single day in its own column', () => {
    const a = mkAction({ earliest: '2026-05-12' }); // a Tuesday
    const m = layoutMonth(2026, 4, [a], '2026-05-01');
    expect(parts(m)).toEqual([[2, 2, 2, 0, false, false]]);
    expect(findCell(m, '2026-05-12').actions).toEqual([a]);
    expect(findCell(m, '2026-05-13').actions).toEqual([]);
  });

  it('draws a window as one part for each week it is in', () => {
    const a = mkAction({ earliest: '2026-05-07', latest: '2026-05-19' });
    expect(parts(layoutMonth(2026, 4, [a], '2026-05-01'))).toEqual([
      [1, 4, 6, 0, false, true],
      [2, 0, 6, 0, true, true],
      [3, 0, 2, 0, true, false],
    ]);
  });

  it('cuts a window at the ends of the month', () => {
    const a = mkAction({ earliest: '2026-04-28', latest: '2026-05-03' });
    expect(parts(layoutMonth(2026, 3, [a], '2026-04-01'))).toEqual([[4, 2, 4, 0, false, true]]);
    expect(parts(layoutMonth(2026, 4, [a], '2026-05-01'))).toEqual([
      [0, 5, 6, 0, true, true],
      [1, 0, 0, 0, true, false],
    ]);
  });

  it('draws bars that share a day in lanes of their own, and reuses a lane once it is free', () => {
    const early = mkAction({ earliest: '2026-05-10', latest: '2026-05-12' });
    const long = mkAction({ earliest: '2026-05-11', latest: '2026-05-20', plantId: 'p2' });
    const late = mkAction({ earliest: '2026-05-13', latest: '2026-05-14', plantId: 'p3' });
    const m = layoutMonth(2026, 4, [late, long, early], '2026-05-01');
    expect(parts(m, early)).toEqual([[2, 0, 2, 0, false, false]]);
    expect(parts(m, long)[0]).toEqual([2, 1, 6, 1, false, true]);
    expect(parts(m, late)).toEqual([[2, 3, 4, 0, false, false]]);
    expect(m.weeks.map((w) => w.lanes)).toEqual([0, 0, 2, 1, 0, 0]);
  });

  it('draws as many as there are lanes, and counts the rest on each day', () => {
    const actions = Array.from({ length: MAX_LANES + 2 }, (_, i) =>
      mkAction({ plantId: `p${i}`, earliest: '2026-05-13', latest: '2026-05-14' }),
    );
    const m = layoutMonth(2026, 4, actions, '2026-05-01');
    expect(m.weeks[2].lanes).toBe(MAX_LANES);
    expect(m.weeks[2].segments).toHaveLength(MAX_LANES);
    expect(m.weeks[2].days.map((d) => d.hiddenCount)).toEqual([0, 0, 0, 2, 2, 0, 0]);
    expect(findCell(m, '2026-05-13').actions).toHaveLength(MAX_LANES + 2);
  });

  it('hasConflict is true iff at least one action has conflicts', () => {
    const a = mkAction({ earliest: '2026-05-14', conflicts: ['some warning'] });
    const m = layoutMonth(
      2026,
      4,
      [a, mkAction({ earliest: '2026-05-14', plantId: 'p2' })],
      '2026-05-01',
    );
    expect(findCell(m, '2026-05-14').hasConflict).toBe(true);
    expect(findCell(m, '2026-05-15').hasConflict).toBe(false);
  });

  it('isToday flags the today cell only', () => {
    const m = layoutMonth(2026, 4, [], '2026-05-15');
    expect(findCell(m, '2026-05-15').isToday).toBe(true);
    expect(findCell(m, '2026-05-14').isToday).toBe(false);
  });

  it('isOverdue when the bar ends before today', () => {
    const a = mkAction({ earliest: '2026-05-10', latest: '2026-05-10' });
    const m = layoutMonth(2026, 4, [a], '2026-05-20');
    expect(findCell(m, '2026-05-10').isOverdue).toBe(true);
    // A future action is not overdue
    const b = mkAction({ earliest: '2026-05-25', latest: '2026-05-25', plantId: 'p2' });
    const m2 = layoutMonth(2026, 4, [b], '2026-05-20');
    expect(findCell(m2, '2026-05-25').isOverdue).toBe(false);
  });

  it('draws only the date of an inverted window (latest < earliest)', () => {
    // A plan produces this when its bounds conflict.
    const a = mkAction({ earliest: '2026-05-12', latest: '2026-05-10' });
    const m = layoutMonth(2026, 4, [a], '2026-05-01');
    expect(findCell(m, '2026-05-12').actions.length).toBe(1);
    expect(findCell(m, '2026-05-11').actions.length).toBe(0);
  });

  it('actionCount reflects per-day intersections (multi-day window counts per covered day)', () => {
    const a = mkAction({ earliest: '2026-05-11', latest: '2026-05-13' });
    const m = layoutMonth(2026, 4, [a], '2026-05-01');
    // Three in-month cells contain this action
    expect(m.actionCount).toBe(3);
  });
});

describe('monthsCoveringActions', () => {
  it('returns empty for empty input', () => {
    expect(monthsCoveringActions([])).toEqual([]);
  });

  it('enumerates every month from earliest to latest inclusive', () => {
    const actions = [
      mkAction({ earliest: '2026-04-08', latest: '2026-04-15' }),
      mkAction({ earliest: '2026-06-20', latest: '2026-06-25', plantId: 'p2' }),
    ];
    expect(monthsCoveringActions(actions)).toEqual([
      { year: 2026, month: 3 },
      { year: 2026, month: 4 },
      { year: 2026, month: 5 },
    ]);
  });

  it('handles a single-month span', () => {
    const actions = [mkAction({ earliest: '2026-05-01', latest: '2026-05-15' })];
    expect(monthsCoveringActions(actions)).toEqual([{ year: 2026, month: 4 }]);
  });

  it('adds one month for a step in a far-off year', () => {
    const actions = [
      mkAction({ earliest: '2027-02-16' }),
      mkAction({ earliest: '2027-05-04', plantId: 'p2' }),
      mkAction({ earliest: '9998-12-31', plantId: 'p3' }),
    ];
    expect(monthsCoveringActions(actions)).toEqual([
      { year: 2027, month: 1 },
      { year: 2027, month: 2 },
      { year: 2027, month: 3 },
      { year: 2027, month: 4 },
      { year: 9998, month: 11 },
    ]);
  });

  it('keeps six empty months between steps, and drops seven', () => {
    const between = (latest: string) =>
      monthsCoveringActions([
        mkAction({ earliest: '2027-01-31' }),
        mkAction({ earliest: latest, plantId: 'p2' }),
      ]).length;
    expect(between('2027-08-01')).toBe(8);
    expect(between('2027-09-01')).toBe(2);
  });

  it('shows every month of a window, however long the schedule', () => {
    const actions = [2025, 2026, 2027, 2028].map((year) =>
      mkAction({ earliest: `${year}-01-10`, latest: `${year}-12-10`, plantId: `p${year}` }),
    );
    expect(monthsCoveringActions(actions)).toHaveLength(48);
  });

  it('runs to a date outside its window, not to the window', () => {
    const action = mkAction({ date: '2026-07-01', earliest: '2026-04-01', latest: '2026-04-10' });
    expect(monthsCoveringActions([action])).toEqual([{ year: 2026, month: 6 }]);
  });

  it('wraps year correctly', () => {
    const actions = [
      mkAction({ earliest: '2026-11-15', latest: '2026-11-15' }),
      mkAction({ earliest: '2027-02-15', latest: '2027-02-15', plantId: 'p2' }),
    ];
    expect(monthsCoveringActions(actions)).toEqual([
      { year: 2026, month: 10 },
      { year: 2026, month: 11 },
      { year: 2027, month: 0 },
      { year: 2027, month: 1 },
    ]);
  });
});

describe('barSpan', () => {
  const window = { earliest: '2026-05-01', latest: '2026-05-15' };

  it('covers the window when the date is inside it, ends included', () => {
    for (const date of ['2026-05-01', '2026-05-08', '2026-05-15']) {
      expect(barSpan(mkAction({ ...window, date }))).toEqual({
        from: '2026-05-01',
        to: '2026-05-15',
      });
    }
  });

  it('covers only the date when it falls outside the window', () => {
    for (const date of ['2026-04-30', '2026-05-16']) {
      expect(barSpan(mkAction({ ...window, date }))).toEqual({ from: date, to: date });
    }
  });

  it('puts a late date in its own day cell and none of the window', () => {
    const m = layoutMonth(2026, 4, [mkAction({ ...window, date: '2026-05-20' })], '2026-05-01');
    expect(findCell(m, '2026-05-20').actions.length).toBe(1);
    expect(findCell(m, '2026-05-10').actions.length).toBe(0);
  });
});

function findCell(m: ReturnType<typeof layoutMonth>, date: string) {
  for (const row of m.weeks) for (const cell of row.days) if (cell.date === date) return cell;
  throw new Error(`cell ${date} not in month ${m.year}-${m.month}`);
}
