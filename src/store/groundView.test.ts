import { EMPTY_CLIMATE, type Plan, type PlanEntry } from '@eric/planner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cycleSelectionNextAction } from '../actions/editing/cycleSelection';
import { deleteAction } from '../actions/editing/delete';
import { selectAllAction } from '../actions/editing/selectAll';
import { createAreaSelectAdapter } from '../canvas/adapters/areaSelect';
import { createGardenSceneAdapter } from '../canvas/adapters/gardenScene';
import { createPlanting, createStructure, type Planting, type Structure } from '../model/types';
import { withKnownEndings } from '../testing/knownEndings';
import { blankGarden, useGardenStore } from './gardenStore';
import { changeDays, groundView } from './groundView';
import { usePlanStore } from './planStore';
import { useUiStore } from './uiStore';

const PEAS: PlanEntry = { id: 'e-peas', cultivarId: 'peas', cropId: 'peas' }; // Mar 23 to Jun 8
const TOMATO: PlanEntry = { id: 'e-tomato', cultivarId: 'tomato', cropId: 'tomato' }; // May 4 to Oct 14
const plan = (year: number, id = `p${year}`): Plan => ({
  id,
  version: 1,
  name: `${year} plan`,
  year,
  orderLeadWeeks: 3,
  climate: {
    ...EMPTY_CLIMATE,
    source: 'typed',
    zone: '6b',
    lastFrost: '04-20',
    firstFrost: '10-14',
    frostPattern: 'seasonal',
  },
  entries: [PEAS, TOMATO],
});

const bed = (id = 'bed', x = 0): Structure => ({
  ...createStructure({ type: 'raised-bed', x, y: 0, width: 4, length: 4 }),
  id,
});
const plant = (id: string, cultivarId: string, fields: Partial<Planting> = {}): Planting => ({
  ...createPlanting({ parentId: 'bed', cultivarId, x: 2, y: 2 }),
  id,
  ...fields,
});

const ui = () => useUiStore.getState();
const shown = () => groundView().shown.map((p) => p.id);
function open(plants: Planting[], beds: Structure[] = [bed()], plans: Plan[] = [plan(2027)]) {
  useGardenStore.getState().loadGarden({ ...blankGarden(), structures: beds, plantings: plants });
  usePlanStore.setState({ plans, currentPlanId: plans[0]?.id ?? null });
}

withKnownEndings();
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2027, 0, 15), toFake: ['Date'] });
  ui().reset();
});
afterEach(() => {
  vi.useRealTimers();
  ui().reset();
  usePlanStore.setState({ plans: [], currentPlanId: null });
});

const BOTH = [plant('peas', 'peas'), plant('tomato', 'tomato')];

describe('what is shown', () => {
  it('has every planned plant in the whole season, though its days are outside it', () => {
    const early = { ...PEAS, outdoorDate: '2026-10-05', outDate: '2026-12-01' };
    const late = { ...TOMATO, outdoorDate: '2028-01-17' };
    open(BOTH, undefined, [{ ...plan(2027), entries: [early, late] }]);
    expect(shown()).toEqual(['peas', 'tomato']);
    ui().setGardenDate('2027-04-01');
    expect(shown()).toEqual([]);
  });

  it('is only the plants in the ground on the date', () => {
    open(BOTH);
    expect(shown()).toEqual(['peas', 'tomato']);
    ui().setGardenDate('2027-04-01');
    expect(shown()).toEqual(['peas']);
    ui().setGardenDate('2027-05-10');
    expect(shown()).toEqual(['peas', 'tomato']);
    ui().setGardenDate('2027-06-08');
    expect(shown()).toEqual(['tomato']);
    ui().setGardenDate(null);
    expect(shown()).toEqual(['peas', 'tomato']);
  });

  it("is the season's plants and today's, for the whole season", () => {
    vi.setSystemTime(new Date(2026, 7, 1));
    open([
      plant('now', 'tomato', { plantedOn: '2026-05-04' }),
      plant('gone', 'peas', { plantedOn: '2026-03-23', outOn: '2026-06-01' }),
      plant('next', 'peas'),
    ]);
    expect(shown()).toEqual(['now', 'next']);
    expect(groundView().isShown('gone')).toBe(false);
    expect(groundView().isShown('bed')).toBe(true);
  });

  it('is everything without dates when there is no plan', () => {
    open(BOTH, undefined, []);
    ui().setGardenDate('2027-12-01');
    expect(shown()).toEqual(['peas', 'tomato']);
  });

  it('is worked out once for the same garden, plan, and date', () => {
    open(BOTH);
    expect(groundView()).toBe(groundView());
  });

  it('counts a plant as alone in its bed among those it shares days with', () => {
    open([plant('peas', 'peas'), plant('tomato', 'tomato', { plantedOn: '2027-06-08' })]);
    const [peas, tomato] = groundView().shown;
    expect([groundView().isAlone(peas), groundView().isAlone(tomato)]).toEqual([true, true]);
    open(BOTH);
    expect(groundView().shown.map((p) => groundView().isAlone(p))).toEqual([false, false]);
    ui().setGardenDate('2027-07-01');
    expect(groundView().shown.map((p) => groundView().isAlone(p))).toEqual([true]);
  });
});

describe('a hidden plant', () => {
  beforeEach(() => {
    open(BOTH);
    ui().setActiveLayer('plantings');
    ui().setGardenDate('2027-04-01');
  });

  it("isn't clicked, or reached by Alt-click", () => {
    const hits = createGardenSceneAdapter().hitAll(2, 2);
    expect(hits.map((n) => n.id)).toEqual(['peas', 'bed']);
  });

  it("isn't in a marquee", () => {
    const area = { x: 0, y: 0, width: 4, height: 4 };
    expect(createGardenSceneAdapter().hitTestArea(area)).toEqual(['bed', 'peas']);
    expect(createAreaSelectAdapter().hitTestArea(area)).toEqual(['bed', 'peas']);
  });

  it("isn't selected with everything else", () => {
    selectAllAction.execute({} as never);
    expect(ui().selectedIds).toEqual(['peas']);
  });

  it("isn't reached by Tab", () => {
    for (let i = 0; i < 3; i++) {
      cycleSelectionNextAction.execute({} as never);
      expect(ui().selectedIds).toEqual(['peas']);
    }
  });

  it('leaves the plant that is alone on its day to fill its pot', () => {
    const pot = { ...bed(), layout: { type: 'single' as const } };
    open([plant('peas', 'peas'), plant('tomato', 'tomato')], [pot]);
    const hitsAtEdge = () =>
      createGardenSceneAdapter()
        .hitAll(0.6, 2)
        .map((n) => n.id);
    ui().setGardenDate('2027-04-01');
    expect(hitsAtEdge()).toEqual(['peas', 'bed']);
    ui().setGardenDate('2027-05-10');
    expect(hitsAtEdge()).toEqual(['bed']);
  });

  it('moves with its bed', () => {
    useGardenStore.getState().commitStructureUpdate('bed', { x: 10 });
    const { plantings } = useGardenStore.getState().garden;
    expect(plantings.map((p) => [p.id, p.parentId, p.x])).toEqual([
      ['peas', 'bed', 2],
      ['tomato', 'bed', 2],
    ]);
  });

  it('is deleted with its bed', () => {
    ui().setSelection(['bed']);
    deleteAction.execute({} as never);
    expect(useGardenStore.getState().garden.plantings).toEqual([]);
  });
});

describe('the selection', () => {
  it('loses plants that a change of date hides', () => {
    open(BOTH);
    ui().setSelection(['bed', 'peas', 'tomato']);
    ui().setGardenDate('2027-07-01');
    expect(ui().selectedIds).toEqual(['bed', 'tomato']);
  });

  it('loses plants that another plan hides, and those that deleting the plan does', () => {
    const planted = [plant('old', 'peas', { plantedOn: '2027-03-23', outOn: '2027-06-01' })];
    open(planted, undefined, [plan(2027), plan(2029)]);
    ui().setSelection(['old']);
    usePlanStore.getState().selectPlan('p2029');
    expect(ui().selectedIds).toEqual([]);

    usePlanStore.getState().selectPlan('p2027');
    ui().setSelection(['old']);
    usePlanStore.getState().deletePlan('p2027');
    expect(shown()).toEqual([]);
    expect(ui().selectedIds).toEqual([]);
  });

  it('keeps plants whose own dates change, until something else is selected', () => {
    vi.setSystemTime(new Date(2027, 5, 1));
    open([plant('peas', 'peas', { plantedOn: '2027-03-23' }), plant('tomato', 'tomato')]);
    ui().setGardenDate('2027-06-01');
    ui().setSelection(['peas']);
    useGardenStore.getState().markOut(['peas'], '2027-06-01');
    expect(ui().selectedIds).toEqual(['peas']);
    expect(shown()).toEqual(['peas', 'tomato']);

    ui().addToSelection('tomato');
    expect(shown()).toEqual(['peas', 'tomato']);
    ui().select('tomato');
    expect(shown()).toEqual(['tomato']);
  });

  it('keeps them until the date changes', () => {
    open([plant('peas', 'peas', { plantedOn: '2027-03-23' })]);
    ui().setGardenDate('2027-05-01');
    ui().setSelection(['peas']);
    useGardenStore.getState().markOut(['peas'], '2027-04-01');
    expect(shown()).toEqual(['peas']);
    ui().setGardenDate('2027-05-02');
    expect(shown()).toEqual([]);
    expect(ui().selectedIds).toEqual([]);
  });

  it("keeps planned plants whose sowing's date changes", () => {
    open(BOTH);
    ui().setGardenDate('2027-04-01');
    ui().setSelection(['peas']);
    usePlanStore.getState().updateEntry('p2027', PEAS.id, { outdoorDate: '2027-04-10' });
    expect(shown()).toEqual(['peas']);
    ui().clearSelection();
    expect(shown()).toEqual([]);
  });
});

describe('changeDays', () => {
  it('gives each day that something goes in or comes out, in order, once', () => {
    open([...BOTH, plant('more', 'peas'), plant('undated', 'kale')]);
    expect(changeDays(groundView().times.values())).toEqual([
      '2027-03-23',
      '2027-05-04',
      '2027-06-08',
      '2027-10-14',
    ]);
  });
});
