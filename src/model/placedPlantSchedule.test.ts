import { createPlan, EMPTY_CLIMATE, type Plan, type PlanEntry } from '@eric/planner';
import { describe, expect, it } from 'vitest';
import { getCultivar } from './cultivars';
import { schedulePlacedPlants } from './placedPlantSchedule';

const TODAY = '2027-01-01';
const ROMA = 'tomato.roma';

function plan(climate: Partial<Plan['climate']> = {}, entries: Partial<PlanEntry>[] = []): Plan {
  const base = createPlan({ id: 'plan', name: 'Test', year: 2027 });
  return {
    ...base,
    climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14', ...climate },
    entries: entries.map((e, i) => ({ id: `e${i}`, cultivarId: ROMA, cropId: 'tomato', ...e })),
  };
}

const placed = (id: string, cultivarId = ROMA) => ({ id, cultivarId });

const dates = (result: ReturnType<typeof schedulePlacedPlants>, plantId: string) =>
  Object.fromEntries(
    result.schedule.actions.filter((a) => a.plantId === plantId).map((a) => [a.actionId, a.date]),
  );

const ON_TIME = {
  order: '2027-02-16',
  sow: '2027-03-09',
  'harden-off': '2027-04-27',
  transplant: '2027-05-04',
};

describe('schedulePlacedPlants', () => {
  it("gives a placed plant the plan's dates under its own id", () => {
    const result = schedulePlacedPlants([placed('p1')], plan(), TODAY);
    expect(dates(result, 'p1')).toEqual(ON_TIME);
    expect(result.schedule.actions.every((a) => a.cultivarId === ROMA)).toBe(true);
    expect(result.needsDate).toEqual([]);
    expect(result.noTiming).toEqual([]);
  });

  it('keeps two plants of one cultivar apart, in date order', () => {
    const result = schedulePlacedPlants([placed('b'), placed('a')], plan({}, [{}]), TODAY);
    expect(dates(result, 'a')).toEqual(ON_TIME);
    expect(dates(result, 'b')).toEqual(ON_TIME);
    expect(result.schedule.actions.map((a) => `${a.date} ${a.plantId}`).slice(0, 3)).toEqual([
      '2027-02-16 a',
      '2027-02-16 b',
      '2027-03-09 a',
    ]);
  });

  it("passes on the plan entry's date and method for that cultivar", () => {
    const entries = [{ method: 'direct' as const, outdoorDate: '2027-05-20' }];
    const result = schedulePlacedPlants([placed('p1')], plan({}, entries), TODAY);
    const ids = Object.keys(dates(result, 'p1'));
    expect(dates(result, 'p1')[ids[ids.length - 1]]).toBe('2027-05-20');
    expect(ids).not.toContain('harden-off');
  });

  it('takes the first of two entries', () => {
    const entries = [{ outdoorDate: '2027-05-10' }, { outdoorDate: '2027-05-30' }];
    const result = schedulePlacedPlants([placed('p1')], plan({}, entries), TODAY);
    expect(dates(result, 'p1').transplant).toBe('2027-05-10');
  });

  it('dates two sowings of one cultivar apart', () => {
    const basil = { cultivarId: 'basil', cropId: 'basil' };
    const sowings = plan({}, [
      { ...basil, id: 'a', outdoorDate: '2027-05-11' },
      { ...basil, id: 'b', outdoorDate: '2027-06-15' },
    ]);
    const plants = [
      { ...placed('p1', 'basil'), planEntryId: 'a' },
      { ...placed('p2', 'basil'), planEntryId: 'b' },
    ];
    const result = schedulePlacedPlants(plants, sowings, TODAY);
    expect(dates(result, 'p1').transplant).toBe('2027-05-11');
    expect(dates(result, 'p2').transplant).toBe('2027-06-15');
  });

  it('dates a seedling as started indoors, whatever its entry says', () => {
    const direct = plan({}, [{ method: 'direct', outdoorDate: '2027-05-20' }]);
    const seedling = { ...placed('s1'), stage: 'seedling' as const };
    const result = schedulePlacedPlants([seedling, placed('p1')], direct, TODAY);
    expect(dates(result, 's1')).toMatchObject({
      'harden-off': '2027-05-13',
      transplant: '2027-05-20',
    });
    expect(Object.keys(dates(result, 'p1'))).toEqual(['order', 'sow-outdoors']);
  });

  it('puts a seedling whose crop has no indoor timing in noTiming', () => {
    const carrot = placed('p1', 'carrot');
    const seedling = { ...placed('s1', 'carrot'), stage: 'seedling' as const };
    const result = schedulePlacedPlants([seedling, carrot], plan(), TODAY);
    expect(result.noTiming).toEqual(['s1']);
    expect(dates(result, 's1')).toEqual({});
    expect(Object.keys(dates(result, 'p1'))).toEqual(['order', 'sow-outdoors']);
  });

  it("ignores another cultivar's entry", () => {
    const entries = [{ cultivarId: 'tomato.brandywine', outdoorDate: '2027-05-30' }];
    const result = schedulePlacedPlants([placed('p1')], plan({}, entries), TODAY);
    expect(dates(result, 'p1')).toEqual(ON_TIME);
  });

  it('lists a plant with no timing, or no cultivar, in noTiming', () => {
    const result = schedulePlacedPlants(
      [placed('grass', 'lemongrass'), placed('gone', 'does-not-exist'), placed('p1')],
      plan(),
      TODAY,
    );
    expect(result.noTiming).toEqual(['grass', 'gone']);
    expect(result.needsDate).toEqual([]);
    expect(dates(result, 'p1')).toEqual(ON_TIME);
  });

  it("dates a cultivar that is only in the garden's collection", () => {
    const roma = getCultivar(ROMA);
    if (!roma) throw new Error('no Roma');
    const collection = [{ ...roma, id: 'tomato.mine' }];
    const result = schedulePlacedPlants([placed('p1', 'tomato.mine')], plan(), TODAY, collection);
    expect(result.noTiming).toEqual([]);
    expect(dates(result, 'p1')).toEqual(ON_TIME);
  });

  it("dates a plant whose cultivar this garden lacks by its entry's crop", () => {
    const gone = { cultivarId: 'tomato.gone' };
    const result = schedulePlacedPlants([placed('p1', 'tomato.gone')], plan({}, [gone]), TODAY);
    expect(result.noTiming).toEqual([]);
    expect(dates(result, 'p1')).toEqual(ON_TIME);
  });

  it("collects the plan's flags, each with the plants it covers", () => {
    const entries = [{ outdoorDate: '2027-06-30' }];
    const result = schedulePlacedPlants(
      [placed('p1'), placed('r1', 'asparagus'), placed('p2'), placed('g', 'lemongrass')],
      plan({ zone: '2b' }, entries),
      TODAY,
    );
    expect([...result.flagged]).toEqual([
      ['after-window', ['p1', 'p2']],
      ['not-hardy', ['r1']],
    ]);
    expect(schedulePlacedPlants([placed('p1')], plan(), TODAY).flagged.size).toBe(0);
  });

  it.each(['frost-free', 'any-month'] as const)('needs a date in a %s climate', (frostPattern) => {
    const climate = { frostPattern, lastFrost: null, firstFrost: null };
    const none = schedulePlacedPlants([placed('p1')], plan(climate), TODAY);
    expect(none.needsDate).toEqual(['p1']);
    expect(none.schedule.actions).toEqual([]);

    const dated = schedulePlacedPlants(
      [placed('p1')],
      plan(climate, [{ outdoorDate: '2027-05-10' }]),
      TODAY,
    );
    expect(dated.needsDate).toEqual([]);
    expect(dates(dated, 'p1').transplant).toBe('2027-05-10');
  });

  it('needs a date for a crop counted from a first frost that is not set', () => {
    const result = schedulePlacedPlants(
      [placed('p1', 'garlic'), placed('p2')],
      plan({ firstFrost: null }),
      TODAY,
    );
    expect(result.needsDate).toEqual(['p1']);
    expect(dates(result, 'p2')).toEqual(ON_TIME);
  });
});
