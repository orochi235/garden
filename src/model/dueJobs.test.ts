import { createPlan, EMPTY_CLIMATE, type Plan, type PlanEntry } from '@eric/planner';
import { describe, expect, it } from 'vitest';
import { getCultivar } from './cultivars';
import { type DueJob, dueJobs, nextJob } from './dueJobs';
import type { PlantRef, Stage } from './planLinks';

const TODAY = '2027-01-01';
const ROMA = 'tomato.roma';
const TOMATO: PlanEntry = { id: 'e', cultivarId: ROMA, cropId: 'tomato' };

const planOf = (...entries: PlanEntry[]): Plan => ({
  ...createPlan({ id: 'plan', name: 'Test', year: 2027 }),
  climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' },
  entries,
});
const PLAN = planOf(TOMATO);

let made = 0;
const plants = (count: number, stage: Stage, over: Partial<PlantRef> = {}): PlantRef[] =>
  Array.from({ length: count }, () => ({
    id: `p${++made}`,
    cultivarId: ROMA,
    stage,
    parentId: stage === 'seedling' ? 'tray' : 'bed',
    ...over,
  }));

const counts = (jobs: DueJob[]) => jobs.map((j) => [j.actionId, j.count]);
const jobOf = (jobs: DueJob[], actionId: string) => jobs.find((j) => j.actionId === actionId);

describe('dueJobs', () => {
  it('lists every step for four planned plants', () => {
    const four = plants(4, 'planned');
    const { jobs, noIndoorTiming } = dueJobs(four, four, PLAN, TODAY);
    expect(jobs.map((j) => [j.actionId, j.label, j.date, j.count])).toEqual([
      ['order', 'Order seeds', '2027-02-16', 4],
      ['sow', 'Sow indoors', '2027-03-09', 4],
      ['harden-off', 'Harden off', '2027-04-27', 4],
      ['transplant', 'Transplant outdoors', '2027-05-04', 4],
    ]);
    expect(jobs.every((j) => j.entryId === 'e' && j.cultivarId === ROMA)).toBe(true);
    expect(jobs.map((j) => j.when)).toEqual(jobs.map((j) => ({ kind: 'on', date: j.date })));
    expect(noIndoorTiming).toEqual([]);
  });

  it('starts a seedling at hardening off', () => {
    const seedling = plants(1, 'seedling');
    expect(counts(dueJobs(seedling, seedling, PLAN, TODAY).jobs)).toEqual([
      ['harden-off', 1],
      ['transplant', 1],
    ]);
  });

  it('asks only for the seedlings still to sow', () => {
    const all = [...plants(12, 'planned'), ...plants(8, 'seedling')];
    expect(counts(dueJobs(all, all, PLAN, TODAY).jobs)).toEqual([
      ['order', 4],
      ['sow', 4],
      ['harden-off', 12],
      ['transplant', 12],
    ]);
  });

  it('asks for no order once it is placed, for that sowing only', () => {
    const later = { ...TOMATO, id: 'later', outdoorDate: '2027-05-18' };
    const plan = planOf({ ...TOMATO, orderedOn: '2027-02-03' }, later);
    const all = [
      ...plants(2, 'planned', { planEntryId: 'e' }),
      ...plants(3, 'planned', { planEntryId: 'later' }),
    ];
    const orders = (today: string) =>
      dueJobs(all, all, plan, today)
        .jobs.filter((j) => j.actionId === 'order')
        .map((j) => [j.entryId, j.count]);
    expect(orders(TODAY)).toEqual([['later', 3]]);
    expect(orders('2027-03-08')).toEqual([['later', 3]]);
    expect(jobOf(dueJobs(all, all, plan, TODAY).jobs, 'sow')?.count).toBe(2);
  });

  it('asks for no order of a direct sowing once it is placed', () => {
    const carrot = { id: 'c', cultivarId: 'carrot', cropId: 'carrot', orderedOn: '2027-01-01' };
    const one = plants(1, 'planned', { cultivarId: 'carrot' });
    expect(counts(dueJobs(one, one, planOf(carrot), TODAY).jobs)).toEqual([['sow-outdoors', 1]]);
  });

  describe('with some seedlings hardening off', () => {
    const hardening = (count: number, over: Partial<PlantRef> = {}) =>
      plants(count, 'seedling', { hardeningSince: '2027-04-27', ...over });

    it('counts the rest, and names them', () => {
      const waiting = plants(3, 'seedling');
      const all = [...hardening(5), ...waiting];
      const { jobs } = dueJobs(all, all, PLAN, TODAY);
      expect(counts(jobs)).toEqual([
        ['harden-off', 3],
        ['transplant', 8],
      ]);
      expect(jobOf(jobs, 'harden-off')?.seedlingIds).toEqual(waiting.map((p) => p.id));
      expect(jobOf(jobs, 'transplant')?.seedlingIds).toEqual([]);
    });

    it('drops the job once all are', () => {
      const all = hardening(4);
      expect(counts(dueJobs(all, all, PLAN, TODAY).jobs)).toEqual([['transplant', 4]]);
    });

    it('counts a bed by its plants that no such seedling is for', () => {
      const bed = plants(4, 'planned');
      const jobs = (...seedlings: PlantRef[]) =>
        dueJobs(bed, [...bed, ...seedlings], PLAN, TODAY).jobs;
      expect(jobOf(jobs(...hardening(4)), 'harden-off')).toBeUndefined();
      expect(jobOf(jobs(...hardening(1), ...plants(3, 'seedling')), 'harden-off')).toMatchObject({
        count: 3,
        seedlingIds: [],
      });
      expect(jobOf(jobs(...hardening(4)), 'transplant')?.count).toBe(4);
    });

    it('counts the seedlings of a direct sowing the same way', () => {
      const plan = planOf({ id: 'b', cultivarId: 'basil', cropId: 'basil', method: 'direct' });
      const basil = { cultivarId: 'basil' };
      const all = [...hardening(2, basil), ...plants(1, 'seedling', basil)];
      expect(counts(dueJobs(all, all, plan, TODAY).jobs)).toEqual([
        ['harden-off', 1],
        ['transplant', 3],
      ]);
    });
  });

  it('never counts more than a bed holds', () => {
    const bed = plants(4, 'planned');
    const all = [...bed, ...plants(8, 'planned', { parentId: 'other' })];
    expect(counts(dueJobs(bed, all, PLAN, TODAY).jobs)).toEqual([
      ['order', 4],
      ['sow', 4],
      ['harden-off', 4],
      ['transplant', 4],
    ]);
  });

  it.each(['planted', 'finished'] as const)('asks nothing for a %s plant', (stage) => {
    const planted = plants(3, stage);
    expect(dueJobs(planted, planted, PLAN, TODAY)).toEqual({ jobs: [], noIndoorTiming: [] });

    const all = [...planted, ...plants(2, 'planned')];
    expect(dueJobs(all, all, PLAN, TODAY).jobs.map((j) => j.count)).toEqual([2, 2, 2, 2]);
  });

  it('counts a tray by its seedlings', () => {
    const tray = plants(12, 'seedling');
    const all = [...tray, ...plants(4, 'planned')];
    const twelve = [
      ['harden-off', 12],
      ['transplant', 12],
    ];
    expect(counts(dueJobs(tray, all, PLAN, TODAY).jobs)).toEqual(twelve);
    expect(counts(dueJobs(all, all, PLAN, TODAY).jobs)).toEqual(twelve);
  });

  it('counts a direct sowing by its plants, and its seedlings apart', () => {
    const plan = planOf({ ...TOMATO, method: 'direct', outdoorDate: '2027-05-20' });
    const all = [...plants(5, 'planned'), ...plants(3, 'seedling')];
    const { jobs } = dueJobs(all, all, plan, TODAY);
    expect(jobs.map((j) => [j.actionId, j.date, j.count])).toEqual([
      ['order', '2027-04-29', 5],
      ['harden-off', '2027-05-13', 3],
      ['transplant', '2027-05-20', 3],
      ['sow-outdoors', '2027-05-20', 5],
    ]);
    expect(new Set(jobs.map((j) => j.key)).size).toBe(4);
  });

  it('counts two sowings of one cultivar apart, in date order', () => {
    const later = { ...TOMATO, id: 'later', outdoorDate: '2027-05-08' };
    const all = [
      ...plants(2, 'planned', { planEntryId: 'later' }),
      ...plants(3, 'planned', { planEntryId: 'e' }),
    ];
    const { jobs } = dueJobs(all, all, planOf(TOMATO, later), '2027-04-25');
    expect(jobs.map((j) => [j.entryId, j.actionId, j.count])).toEqual([
      ['e', 'harden-off', 3],
      ['later', 'harden-off', 2],
      ['e', 'transplant', 3],
      ['later', 'transplant', 2],
    ]);
    expect(new Set(jobs.map((j) => j.key)).size).toBe(4);
  });

  it('keeps a job to the end of its window', () => {
    const one = plants(1, 'planned');
    const transplant = (today: string) =>
      jobOf(dueJobs(one, one, PLAN, today).jobs, 'transplant')?.when;
    expect(transplant('2027-05-04')).toEqual({ kind: 'on', date: '2027-05-04' });
    expect(transplant('2027-05-06')).toEqual({ kind: 'by', date: '2027-05-08' });
    expect(transplant('2027-05-08')).toEqual({ kind: 'by', date: '2027-05-08' });
    expect(transplant('2027-05-09')).toBeUndefined();
  });

  it('keeps a hand-set date past its window until that date', () => {
    const one = plants(1, 'planned');
    const plan = planOf({ ...TOMATO, outdoorDate: '2027-06-01' });
    const transplant = (today: string) =>
      jobOf(dueJobs(one, one, plan, today).jobs, 'transplant')?.when;
    expect(transplant('2027-05-25')).toEqual({ kind: 'on', date: '2027-06-01' });
    expect(transplant('2027-06-01')).toEqual({ kind: 'on', date: '2027-06-01' });
    expect(transplant('2027-06-02')).toBeUndefined();
  });

  it('keeps hardening off while its transplant is due', () => {
    const one = plants(1, 'planned');
    const hardenOff = (today: string) =>
      jobOf(dueJobs(one, one, PLAN, today).jobs, 'harden-off')?.when;
    expect(hardenOff('2027-04-27')).toEqual({ kind: 'on', date: '2027-04-27' });
    expect(hardenOff('2027-05-01')).toEqual({ kind: 'before-transplant' });
    expect(hardenOff('2027-05-08')).toEqual({ kind: 'before-transplant' });
    expect(hardenOff('2027-05-09')).toBeUndefined();
  });

  it('says to order now while it can still help', () => {
    const one = plants(1, 'planned');
    const order = (today: string) => jobOf(dueJobs(one, one, PLAN, today).jobs, 'order')?.when;
    expect(order('2027-02-16')).toEqual({ kind: 'on', date: '2027-02-16' });
    expect(order('2027-03-01')).toEqual({ kind: 'order-now' });
    expect(order('2027-04-06')).toEqual({ kind: 'order-now' });
    expect(order('2027-04-07')).toBeUndefined();
  });

  it('names a crop with no indoor timing', () => {
    const carrots = { cultivarId: 'carrot' };
    const tray = plants(2, 'seedling', carrots);
    expect(dueJobs(tray, tray, planOf(), TODAY)).toEqual({ jobs: [], noIndoorTiming: ['carrot'] });

    const sown = plants(2, 'planned', carrots);
    const { jobs, noIndoorTiming } = dueJobs(sown, [...sown, ...tray], planOf(), TODAY);
    expect(counts(jobs)).toEqual([
      ['order', 2],
      ['sow-outdoors', 2],
    ]);
    expect(noIndoorTiming).toEqual([]);
  });

  it('names such a crop once, whichever of its sowings the seedlings are from', () => {
    const carrot = { cultivarId: 'carrot', cropId: 'carrot' };
    const plan = planOf({ ...carrot, id: 'a' }, { ...carrot, id: 'b' });
    const tray = ['a', 'b'].flatMap((planEntryId) =>
      plants(1, 'seedling', { cultivarId: 'carrot', planEntryId }),
    );
    expect(dueJobs(tray, tray, plan, TODAY).noIndoorTiming).toEqual(['carrot']);
  });

  it('dates plants in no entry by the climate', () => {
    const all = [...plants(3, 'planned'), ...plants(1, 'seedling')];
    const { jobs } = dueJobs(all, all, planOf(), TODAY);
    expect(jobs.every((j) => j.entryId === null)).toBe(true);
    expect(counts(jobs)).toEqual([
      ['order', 2],
      ['sow', 2],
      ['harden-off', 3],
      ['transplant', 3],
    ]);
    expect(jobOf(jobs, 'transplant')?.date).toBe('2027-05-04');
  });

  it("dates a cultivar that is only in the garden's collection", () => {
    const roma = getCultivar(ROMA);
    if (!roma) throw new Error('no Roma');
    const mine = plants(1, 'planned', { cultivarId: 'tomato.mine' });
    const collection = [{ ...roma, id: 'tomato.mine' }];
    expect(dueJobs(mine, mine, planOf(), TODAY, collection).jobs).toHaveLength(4);
    expect(dueJobs(mine, mine, planOf(), TODAY).jobs).toEqual([]);
  });

  it('has no jobs without a date to count from', () => {
    const plan = { ...PLAN, climate: EMPTY_CLIMATE };
    const all = [...plants(1, 'planned'), ...plants(1, 'seedling')];
    expect(dueJobs(all, all, plan, TODAY)).toEqual({ jobs: [], noIndoorTiming: [] });
  });
});

describe('nextJob', () => {
  const nextOn = (entry: PlanEntry, all: PlantRef[], today: string) => {
    const job = nextJob(entry, all, planOf(entry), today);
    return job && [job.actionId, job.when.kind, job.count];
  };

  it.each([
    ['nothing placed', [], 1],
    ['planned plants', plants(3, 'planned'), 3],
  ])('moves on from a late order, and from hardening off, with %s', (_, all, count) => {
    const on = (today: string) => nextOn(TOMATO, all, today);
    expect(on('2027-02-16')).toEqual(['order', 'on', count]);
    expect(on('2027-03-08')).toEqual(['order', 'order-now', count]);
    expect(on('2027-03-09')).toEqual(['sow', 'on', count]);
    expect(on('2027-04-06')).toEqual(['sow', 'by', count]);
    expect(on('2027-04-07')).toEqual(['harden-off', 'on', count]);
    expect(on('2027-05-03')).toEqual(['harden-off', 'before-transplant', count]);
    expect(on('2027-05-04')).toEqual(['transplant', 'on', count]);
    expect(on('2027-05-08')).toEqual(['transplant', 'by', count]);
    expect(on('2027-05-09')).toBeUndefined();
  });

  it('moves seedlings on from hardening off, whatever their entry says', () => {
    const direct: PlanEntry = { ...TOMATO, method: 'direct', outdoorDate: '2027-05-04' };
    for (const entry of [TOMATO, direct]) {
      const on = (today: string) => nextOn(entry, plants(2, 'seedling'), today);
      expect(on('2027-03-08')).toEqual(['harden-off', 'on', 2]);
      expect(on('2027-03-09')).toEqual(['harden-off', 'on', 2]);
      expect(on('2027-05-03')).toEqual(['harden-off', 'before-transplant', 2]);
      expect(on('2027-05-04')).toEqual(['transplant', 'on', 2]);
    }
  });

  it.each([
    ['direct', 'carrot', 'sow-outdoors'],
    ['plant', 'potato', 'plant-out'],
  ] as const)('moves on from the order of a %s crop on its outdoor date', (method, crop, step) => {
    const entry = { id: 'e', cultivarId: crop, cropId: crop, method, outdoorDate: '2027-04-10' };
    expect(nextOn(entry, [], '2027-04-09')).toEqual(['order', 'order-now', 1]);
    expect(nextOn(entry, [], '2027-04-10')).toEqual([step, 'on', 1]);
  });

  it('leaves both jobs in the full list', () => {
    const one = plants(1, 'planned');
    const ids = (today: string) => dueJobs(one, one, PLAN, today).jobs.map((j) => j.actionId);
    expect(ids('2027-03-09')).toEqual(['order', 'sow', 'harden-off', 'transplant']);
    expect(ids('2027-05-04')).toEqual(['harden-off', 'transplant']);
  });

  it('gives an unplaced entry its next job', () => {
    expect(nextJob(TOMATO, [], PLAN, '2027-04-10')).toMatchObject({
      entryId: 'e',
      actionId: 'harden-off',
      count: 1,
      when: { kind: 'on', date: '2027-04-27' },
    });
  });

  it('counts the plants an entry has, and no other', () => {
    const other = { ...TOMATO, id: 'other' };
    const plan = planOf(TOMATO, other);
    const all = [
      ...plants(5, 'planned', { planEntryId: 'e' }),
      ...plants(5, 'seedling', { planEntryId: 'e' }),
    ];
    expect(nextJob(TOMATO, all, plan, TODAY)).toMatchObject({ actionId: 'harden-off', count: 5 });
    expect(nextJob(other, all, plan, TODAY)).toMatchObject({ actionId: 'order', count: 1 });
  });

  it('has none once every plant is planted, or the season is over', () => {
    expect(nextJob(TOMATO, plants(2, 'planted'), PLAN, TODAY)).toBeUndefined();
    expect(nextJob(TOMATO, [], PLAN, '2027-07-01')).toBeUndefined();
  });

  it('dates an entry whose cultivar this garden lacks', () => {
    const gone = { ...TOMATO, cultivarId: 'tomato.gone' };
    expect(nextJob(gone, [], planOf(gone), TODAY)?.date).toBe('2027-02-16');
  });
});
