import { describe, expect, it } from 'vitest';
import {
  type ActionDef,
  buildSchedule,
  type Constraint,
  resolveAnchor,
  resolveConstraint,
  type ScheduleInputs,
} from './engine';

describe('engine types', () => {
  it('exports the expected types', () => {
    const c: Constraint = { kind: 'exact', anchor: { kind: 'absolute', date: '2026-05-15' } };
    const a: ActionDef = { id: 'transplant', label: 'Transplant', constraints: [c] };
    const inputs: ScheduleInputs = {
      plants: [{ id: 'p1', cultivarId: 'tomato', actions: [a] }],
      today: '2026-03-01',
    };
    expect(inputs.plants).toHaveLength(1);
  });
});

describe('resolveAnchor', () => {
  const ctx = {
    lastFrostDate: '2026-04-30',
    firstFrostDate: '2026-10-15',
    today: '2026-03-01',
    actionDates: new Map<string, string>([['sow', '2026-03-08']]),
  };

  it('resolves last-frost', () => {
    expect(resolveAnchor({ kind: 'last-frost' }, ctx)).toBe('2026-04-30');
  });
  it('resolves first-frost', () => {
    expect(resolveAnchor({ kind: 'first-frost' }, ctx)).toBe('2026-10-15');
  });
  it('resolves absolute', () => {
    expect(resolveAnchor({ kind: 'absolute', date: '2026-07-04' }, ctx)).toBe('2026-07-04');
  });
  it('resolves today', () => {
    expect(resolveAnchor({ kind: 'today' }, ctx)).toBe('2026-03-01');
  });
  it('resolves action ref', () => {
    expect(resolveAnchor({ kind: 'action', actionId: 'sow' }, ctx)).toBe('2026-03-08');
  });
  it('returns null for missing data', () => {
    const empty = { today: '2026-03-01', actionDates: new Map<string, string>() };
    expect(resolveAnchor({ kind: 'last-frost' }, empty)).toBeNull();
    expect(resolveAnchor({ kind: 'action', actionId: 'sow' }, empty)).toBeNull();
  });
});

describe('resolveConstraint', () => {
  const ctx = {
    today: '2026-03-01',
    lastFrostDate: '2026-04-30',
    actionDates: new Map<string, string>(),
  };

  it('exact constraint with no offset returns the anchor date', () => {
    expect(
      resolveConstraint({ kind: 'exact', anchor: { kind: 'absolute', date: '2026-05-15' } }, ctx),
    ).toBe('2026-05-15');
  });

  it('lower with negative offset (4 weeks before last-frost)', () => {
    expect(
      resolveConstraint(
        {
          kind: 'lower',
          anchor: { kind: 'last-frost' },
          offset: { amount: -4, unit: 'weeks' },
        },
        ctx,
      ),
    ).toBe('2026-04-02');
  });

  it('upper with negative day offset', () => {
    expect(
      resolveConstraint(
        {
          kind: 'upper',
          anchor: { kind: 'absolute', date: '2026-05-15' },
          offset: { amount: -7, unit: 'days' },
        },
        ctx,
      ),
    ).toBe('2026-05-08');
  });

  it('returns null when anchor cannot be resolved', () => {
    const ctxNoFirstFrost = {
      today: '2026-03-01',
      actionDates: new Map<string, string>(),
    };
    expect(
      resolveConstraint(
        {
          kind: 'exact',
          anchor: { kind: 'first-frost' },
        },
        ctxNoFirstFrost,
      ),
    ).toBeNull();
  });
});

function schedule(constraints: Constraint[], inputs: Partial<ScheduleInputs> = {}) {
  return buildSchedule({
    plants: [{ id: 'p1', cultivarId: 'tomato', actions: [{ id: 'a', label: 'A', constraints }] }],
    today: '2027-01-01',
    ...inputs,
  });
}
const run = (...args: Parameters<typeof schedule>) => schedule(...args).actions;

describe('buildSchedule', () => {
  it('resolves a single exact action', () => {
    const result = buildSchedule({
      plants: [
        {
          id: 'p1',
          cultivarId: 'tomato',
          actions: [
            {
              id: 'transplant',
              label: 'Transplant',
              constraints: [{ kind: 'exact', anchor: { kind: 'absolute', date: '2026-05-15' } }],
            },
          ],
        },
      ],
      today: '2026-03-01',
    });
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0]).toMatchObject({
      plantId: 'p1',
      actionId: 'transplant',
      earliest: '2026-05-15',
      latest: '2026-05-15',
      conflicts: [],
    });
    expect(result.warnings).toEqual([]);
  });

  it('intersects lower + upper bounds into a window', () => {
    const result = buildSchedule({
      plants: [
        {
          id: 'p1',
          cultivarId: 'tomato',
          actions: [
            {
              id: 'sow',
              label: 'Sow indoors',
              constraints: [
                {
                  kind: 'lower',
                  anchor: { kind: 'last-frost' },
                  offset: { amount: -6, unit: 'weeks' },
                },
                {
                  kind: 'upper',
                  anchor: { kind: 'last-frost' },
                  offset: { amount: -4, unit: 'weeks' },
                },
              ],
            },
          ],
        },
      ],
      today: '2026-03-01',
      lastFrostDate: '2026-04-30',
    });
    expect(result.actions[0].earliest).toBe('2026-03-19');
    expect(result.actions[0].latest).toBe('2026-04-02');
  });

  it('flags conflicts when lower > upper', () => {
    const result = buildSchedule({
      plants: [
        {
          id: 'p1',
          cultivarId: 'tomato',
          actions: [
            {
              id: 'sow',
              label: 'Sow',
              constraints: [
                {
                  kind: 'lower',
                  anchor: { kind: 'last-frost' },
                  offset: { amount: -2, unit: 'weeks' },
                },
                {
                  kind: 'upper',
                  anchor: { kind: 'last-frost' },
                  offset: { amount: -4, unit: 'weeks' },
                },
              ],
            },
          ],
        },
      ],
      today: '2026-03-01',
      lastFrostDate: '2026-04-30',
    });
    expect(result.actions[0].conflicts.length).toBeGreaterThan(0);
  });

  it('topologically resolves action references', () => {
    const result = buildSchedule({
      plants: [
        {
          id: 'p1',
          cultivarId: 'tomato',
          actions: [
            {
              id: 'harden-off',
              label: 'Harden off',
              constraints: [
                {
                  kind: 'exact',
                  anchor: { kind: 'action', actionId: 'transplant' },
                  offset: { amount: -7, unit: 'days' },
                },
              ],
            },
            {
              id: 'transplant',
              label: 'Transplant',
              constraints: [{ kind: 'exact', anchor: { kind: 'absolute', date: '2026-05-15' } }],
            },
          ],
        },
      ],
      today: '2026-03-01',
    });
    const harden = result.actions.find((a) => a.actionId === 'harden-off')!;
    expect(harden.earliest).toBe('2026-05-08');
  });

  it('drops actions referencing missing anchors and warns', () => {
    const result = buildSchedule({
      plants: [
        {
          id: 'p1',
          cultivarId: 'tomato',
          actions: [
            {
              id: 'sow',
              label: 'Sow',
              constraints: [{ kind: 'exact', anchor: { kind: 'last-frost' } }],
            },
          ],
        },
      ],
      today: '2026-03-01',
    });
    expect(result.actions).toHaveLength(0);
    expect(result.warnings.some((w) => w.includes('last-frost'))).toBe(true);
  });

  const may1 = { kind: 'absolute', date: '2027-05-01' } as const;

  it.each([
    ['lower', [{ kind: 'upper', anchor: may1 }]],
    ['upper', [{ kind: 'lower', anchor: may1 }]],
    ['lower or upper', [{ kind: 'ideal', anchor: may1 }]],
    ['lower or upper', []],
  ] as [string, Constraint[]][])(
    'warns when it drops an action with no %s bound',
    (bound, given) => {
      expect(schedule(given)).toEqual({
        actions: [],
        warnings: [`Plant p1 action "a" dropped: no ${bound} bound`],
      });
    },
  );

  it('warns when it drops an action whose ideal has nothing to count from', () => {
    const ideal: Constraint = { kind: 'ideal', anchor: { kind: 'first-frost' } };
    expect(schedule([{ kind: 'exact', anchor: may1 }, ideal])).toEqual({
      actions: [],
      warnings: ['Plant p1 action "a" dropped: missing anchor first-frost'],
    });
  });

  it('takes the last of two ideals', () => {
    const ideal = (date: string): Constraint => ({
      kind: 'ideal',
      anchor: { kind: 'absolute', date },
    });
    const [a] = run([{ kind: 'exact', anchor: may1 }, ideal('2027-05-09'), ideal('2027-05-04')]);
    expect(a.date).toBe('2027-05-04');
  });

  it('detects cycles among action refs', () => {
    const result = buildSchedule({
      plants: [
        {
          id: 'p1',
          cultivarId: 'tomato',
          actions: [
            {
              id: 'a',
              label: 'A',
              constraints: [{ kind: 'exact', anchor: { kind: 'action', actionId: 'b' } }],
            },
            {
              id: 'b',
              label: 'B',
              constraints: [{ kind: 'exact', anchor: { kind: 'action', actionId: 'a' } }],
            },
          ],
        },
      ],
      today: '2026-03-01',
    });
    expect(result.actions).toHaveLength(0);
    expect(result.warnings.some((w) => w.toLowerCase().includes('cycle'))).toBe(true);
  });

  it('sorts exact actions by date', () => {
    const result = buildSchedule({
      plants: [
        {
          id: 'p2',
          cultivarId: 'basil',
          actions: [
            {
              id: 'sow',
              label: 'Sow',
              constraints: [
                {
                  kind: 'exact',
                  anchor: { kind: 'last-frost' },
                  offset: { amount: -2, unit: 'weeks' },
                },
              ],
            },
          ],
        },
        {
          id: 'p1',
          cultivarId: 'tomato',
          actions: [
            {
              id: 'sow',
              label: 'Sow',
              constraints: [
                {
                  kind: 'exact',
                  anchor: { kind: 'last-frost' },
                  offset: { amount: -6, unit: 'weeks' },
                },
              ],
            },
          ],
        },
      ],
      today: '2026-03-01',
      lastFrostDate: '2026-04-30',
    });
    expect(result.actions.map((a) => a.plantId)).toEqual(['p1', 'p2']);
  });

  it('dates an action by its ideal, inside its window', () => {
    const [a] = run(
      [
        { kind: 'lower', anchor: { kind: 'last-frost' }, offset: { amount: 7, unit: 'days' } },
        { kind: 'ideal', anchor: { kind: 'last-frost' }, offset: { amount: 14, unit: 'days' } },
        { kind: 'upper', anchor: { kind: 'last-frost' }, offset: { amount: 28, unit: 'days' } },
      ],
      { lastFrostDate: '2027-04-20' },
    );
    expect(a).toMatchObject({ date: '2027-05-04', earliest: '2027-04-27', latest: '2027-05-18' });
  });

  it('does not count an ideal as a bound', () => {
    const [a] = run([
      { kind: 'lower', anchor: { kind: 'absolute', date: '2027-04-27' } },
      { kind: 'upper', anchor: { kind: 'absolute', date: '2027-05-18' } },
      { kind: 'ideal', anchor: { kind: 'absolute', date: '2027-06-01' } },
    ]);
    expect(a).toMatchObject({
      date: '2027-06-01',
      earliest: '2027-04-27',
      latest: '2027-05-18',
      conflicts: [],
    });
    expect(run([{ kind: 'ideal', anchor: { kind: 'today' } }])).toEqual([]);
  });

  it('dates an action by its earliest day when it has no ideal', () => {
    const [a] = run([
      { kind: 'lower', anchor: { kind: 'absolute', date: '2027-04-27' } },
      { kind: 'upper', anchor: { kind: 'absolute', date: '2027-05-18' } },
    ]);
    expect(a.date).toBe('2027-04-27');
    expect(a.date).toBe(a.earliest);
  });

  it('resolves a reference to another action from its date, not its earliest', () => {
    const result = buildSchedule({
      plants: [
        {
          id: 'p1',
          cultivarId: 'tomato',
          actions: [
            {
              id: 'harden-off',
              label: 'Harden off',
              constraints: [
                {
                  kind: 'exact',
                  anchor: { kind: 'action', actionId: 'transplant' },
                  offset: { amount: -7, unit: 'days' },
                },
              ],
            },
            {
              id: 'transplant',
              label: 'Transplant',
              constraints: [
                { kind: 'lower', anchor: { kind: 'absolute', date: '2027-04-27' } },
                { kind: 'ideal', anchor: { kind: 'absolute', date: '2027-05-04' } },
                { kind: 'upper', anchor: { kind: 'absolute', date: '2027-05-18' } },
              ],
            },
          ],
        },
      ],
      today: '2027-01-01',
    });
    expect(result.actions.find((a) => a.actionId === 'harden-off')?.date).toBe('2027-04-27');
  });

  it('sorts by date, then plantId', () => {
    const plant = (id: string, ideal: string, earliest: string) => ({
      id,
      cultivarId: 'tomato',
      actions: [
        {
          id: 'sow',
          label: 'Sow',
          constraints: [
            { kind: 'lower' as const, anchor: { kind: 'absolute' as const, date: earliest } },
            { kind: 'ideal' as const, anchor: { kind: 'absolute' as const, date: ideal } },
            { kind: 'upper' as const, anchor: { kind: 'absolute' as const, date: '2027-06-01' } },
          ],
        },
      ],
    });
    const result = buildSchedule({
      plants: [
        plant('p1', '2027-05-10', '2027-04-01'),
        plant('p3', '2027-05-01', '2027-04-10'),
        plant('p2', '2027-05-01', '2027-04-20'),
      ],
      today: '2027-01-01',
    });
    expect(result.actions.map((a) => a.plantId)).toEqual(['p2', 'p3', 'p1']);
  });
});
