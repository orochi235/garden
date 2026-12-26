import { type Climate, EMPTY_CLIMATE, type PlanEntry } from '@eric/planner';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sowCellGesture } from '../../canvas/tools/useSowCellTool';
import { getBuiltinCultivar } from '../../model/cultivars';
import { createTray, trayInteriorOffsetIn } from '../../model/nursery';
import type { Placement } from '../../model/planLinks';
import { useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { describePlacements, PlanSection } from './PlanSection';

// The rows draw their icons on a canvas, which jsdom has none of.
vi.mock('../palette/PaletteItem', async (original) => ({
  ...(await original<typeof import('../palette/PaletteItem')>()),
  SmallPlantIcon: () => null,
}));

const FROSTS: Climate = { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14', zone: '6b' };

const TOMATO: PlanEntry = { id: 't', cultivarId: 'tomato', cropId: 'tomato' };
const CARROT: PlanEntry = { id: 'c', cultivarId: 'carrot', cropId: 'carrot' };
const BASIL: PlanEntry = { id: 'b1', cultivarId: 'basil', cropId: 'basil' };
const LATE_BASIL: PlanEntry = { ...BASIL, id: 'b2', outdoorDate: '2027-06-15' };

const garden = () => useGardenStore.getState();
const ui = () => useUiStore.getState();
const plans = () => usePlanStore.getState();
const plan = () => plans().plans[0];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 1));
  localStorage.clear();
  usePlanStore.setState({ plans: [], currentPlanId: null });
  garden().reset();
  ui().reset();
});

afterEach(() => vi.useRealTimers());

function setPlan(entries: PlanEntry[], climate: Climate = FROSTS) {
  plans().addPlan({
    id: 'p',
    version: 1,
    name: '2027 plan',
    year: 2027,
    orderLeadWeeks: 3,
    climate,
    entries,
  });
}

function show(view: 'garden' | 'nursery' = 'garden') {
  act(() => ui().setAppMode(view));
  const onDragBegin = vi.fn();
  const { unmount } = render(<PlanSection view={view} onDragBegin={onDragBegin} />);
  return { user: userEvent.setup(), onDragBegin, unmount };
}

const rows = () => screen.queryAllByRole('listitem');
/** Each row's lines: its name, where it is, and its next job. */
const lines = () =>
  rows().map((row) => [...row.querySelectorAll('span > span')].map((line) => line.textContent));

function addBed(label: string) {
  garden().addStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 8 });
  const bed = garden().garden.structures.at(-1);
  if (!bed) throw new Error('no bed');
  garden().updateStructure(bed.id, { label });
  return bed.id;
}

function addTray(label = 'Tray 1') {
  const tray = createTray({ rows: 2, cols: 3, cellSize: 'medium', label });
  garden().addTray(tray);
  return garden().garden.nursery.trays[0];
}

describe('what the plan needs', () => {
  it('offers to plan a season when there is no plan', async () => {
    const { user } = show();
    // Not "Season plan", which is the name of the button in the menu bar.
    expect(screen.getByRole('button', { name: 'Your plan' })).toBeDefined();
    expect(screen.getByText('Get sowing and planting dates for your crops.')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Plan a season' }));
    expect(ui().planOpen).toBe(true);
  });

  it('asks for frost dates', async () => {
    setPlan([TOMATO], EMPTY_CLIMATE);
    const { user } = show();
    expect(screen.getByText('Set your frost dates to see when to plant.')).toBeDefined();
    expect(lines()).toEqual([['Tomato', 'not placed']]);
    await user.click(screen.getByRole('button', { name: 'Set frost dates' }));
    expect(ui()).toMatchObject({ planOpen: true, planFocus: 'climate' });
  });

  it.each(['frost-free', 'any-month'] as const)(
    'does not ask for frost dates where the frost pattern is %s',
    (frostPattern) => {
      setPlan([TOMATO], { ...EMPTY_CLIMATE, frostPattern });
      show();
      expect(screen.queryByText(/Set your frost dates/)).toBeNull();
    },
  );

  it('asks for crops', async () => {
    setPlan([]);
    const { user } = show();
    expect(screen.getByText('Your plan has no crops yet.')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Add crops' }));
    expect(ui()).toMatchObject({ planOpen: true, planFocus: 'crops' });
  });

  it('asks for one thing at a time, frost dates first', () => {
    setPlan([], EMPTY_CLIMATE);
    show();
    expect(screen.getByRole('button', { name: 'Set frost dates' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Add crops' })).toBeNull();
  });

  it('opens the Plan screen from beside the name', async () => {
    setPlan([TOMATO]);
    const { user } = show();
    await user.click(screen.getByRole('button', { name: 'Open 2027 plan' }));
    expect(ui()).toMatchObject({ planOpen: true, planFocus: null });
  });
});

describe('the crops', () => {
  it('shows each crop with where it is and its next job', () => {
    vi.setSystemTime(new Date(2027, 4, 1));
    setPlan([TOMATO, { ...CARROT, outdoorDate: '2027-05-20' }]);
    const bed = addBed('Raised Bed 2');
    const tray = addTray();
    garden().sowCell(tray.id, 0, 0, 'tomato', { planEntryId: 't' });
    garden().sowCell(tray.id, 0, 1, 'tomato', { planEntryId: 't' });
    garden().addPlanting({ parentId: bed, x: 1, y: 1, cultivarId: 'tomato', planEntryId: 't' });
    show();
    expect(lines()).toEqual([
      ['Tomato', '2 in Tray 1 · 1 planned in Raised Bed 2', 'Harden off before transplanting'],
      ['Carrot', 'not placed', 'Order now'],
    ]);
  });

  it('gives a job its date in the short form', () => {
    setPlan([TOMATO]);
    show();
    expect(lines()).toEqual([['Tomato', 'not placed', 'Order seeds Feb 16']]);
  });

  it('lists only crops started indoors in the tray view', () => {
    setPlan([CARROT, TOMATO]);
    show('nursery');
    expect(lines().map(([name]) => name)).toEqual(['Tomato']);
  });

  it('says so in the tray view when no crop is started indoors', () => {
    setPlan([CARROT]);
    show('nursery');
    expect(rows()).toEqual([]);
    expect(screen.getByText('No crops in this plan are started indoors.')).toBeDefined();
  });

  it('drags a row as its cultivar and plan entry', () => {
    setPlan([BASIL, LATE_BASIL]);
    const { onDragBegin } = show();
    const name = within(rows()[1]).getByText('Basil');
    fireEvent.pointerDown(name, { button: 2 });
    expect(onDragBegin).not.toHaveBeenCalled();
    fireEvent.pointerDown(name, { button: 0 });
    expect(onDragBegin).toHaveBeenCalledOnce();
    expect(onDragBegin.mock.calls[0][0]).toMatchObject({
      id: 'basil',
      category: 'plantings',
      planEntryId: 'b2',
    });
  });

  it('lists a crop this garden lacks, and says why it cannot be placed', () => {
    setPlan([{ id: 'x', cultivarId: 'tomato.from-a-file', cropId: 'tomato' }]);
    const { onDragBegin, unmount } = show();
    expect(lines()).toEqual([['Tomato', "Not in this garden's collection", 'Order seeds Feb 16']]);
    fireEvent.pointerDown(screen.getByText('Tomato'), { button: 0 });
    expect(onDragBegin).not.toHaveBeenCalled();
    unmount();

    show('nursery');
    expect(rows()).toHaveLength(1);
    expect(within(rows()[0]).queryByRole('button')).toBeNull();
  });

  it('lists it as any other once the garden has it', () => {
    const tomato = getBuiltinCultivar('tomato');
    if (!tomato) throw new Error('no tomato');
    setPlan([{ id: 'x', cultivarId: 'tomato.from-a-file', cropId: 'tomato' }]);
    show();
    act(() =>
      garden().setCollection([{ ...tomato, id: 'tomato.from-a-file', name: 'Tomato, Nonna' }]),
    );
    expect(lines()).toEqual([['Tomato, Nonna', 'not placed', 'Order seeds Feb 16']]);
  });
});

describe('two sowings of one cultivar', () => {
  const jobs = () => lines().map(([, , job]) => job);

  it('tells two sowings of one cultivar apart by their dates', () => {
    setPlan([BASIL, LATE_BASIL, TOMATO]);
    show();
    const [first, second, tomato] = jobs();
    expect(first).toMatch(/^Order seeds [A-Z][a-z]{2} \d+$/);
    expect(second).toMatch(/^Order seeds [A-Z][a-z]{2} \d+$/);
    expect(first).not.toBe(second);
    expect(tomato).toBe('Order seeds Feb 16');
  });

  it('adds the outdoor date to a job that has none', () => {
    vi.setSystemTime(new Date(2027, 2, 20));
    setPlan([
      { ...BASIL, outdoorDate: '2027-05-15' },
      { ...LATE_BASIL, outdoorDate: '2027-05-20' },
      TOMATO,
    ]);
    show();
    expect(jobs().slice(0, 2)).toEqual([
      'Order now · outdoors May 15',
      'Order now · outdoors May 20',
    ]);
    // The only one of its cultivar needs nothing more.
    expect(jobs()[2]).not.toContain('·');
  });

  it('adds the outdoor date where one deadline serves both', () => {
    vi.setSystemTime(new Date(2027, 4, 3));
    setPlan([
      { ...TOMATO, outdoorDate: '2027-05-01' },
      { ...TOMATO, id: 't2', outdoorDate: '2027-05-02' },
    ]);
    show();
    expect(jobs()).toEqual([
      'Transplant outdoors by May 8 · outdoors May 1',
      'Transplant outdoors by May 8 · outdoors May 2',
    ]);
  });

  it('numbers sowings that share every date, or have none', () => {
    setPlan([TOMATO, { ...TOMATO, id: 't2' }]);
    show();
    expect(jobs()).toEqual([
      'Order seeds Feb 16 · sowing 1 of 2',
      'Order seeds Feb 16 · sowing 2 of 2',
    ]);
    act(() => plans().updatePlan(plan().id, { climate: EMPTY_CLIMATE }));
    expect(jobs()).toEqual(['sowing 1 of 2', 'sowing 2 of 2']);
  });

  it('still dates a sowing that is planted, and has no job', () => {
    setPlan([BASIL, LATE_BASIL]);
    const bed = addBed('Raised Bed 2');
    garden().addPlanting({ parentId: bed, x: 1, y: 1, cultivarId: 'basil', planEntryId: 'b2' });
    const [plant] = garden().garden.plantings;
    garden().updatePlanting(plant.id, { plantedOn: '2027-06-15' });
    show();
    expect(lines()[1]).toEqual(['Basil', '1 planted in Raised Bed 2', 'outdoors Jun 15']);
  });
});

describe('crops here that are not in the plan', () => {
  it('adds what is growing here but not planned', async () => {
    setPlan([TOMATO]);
    const bed = addBed('Raised Bed 2');
    const tray = addTray();
    garden().addPlanting({ parentId: bed, x: 1, y: 1, cultivarId: 'carrot' });
    garden().addPlanting({ parentId: bed, x: 2, y: 2, cultivarId: 'carrot' });
    garden().addPlanting({ parentId: bed, x: 3, y: 3, cultivarId: 'tomato' });
    garden().sowCell(tray.id, 0, 0, 'basil');
    const { user } = show();
    expect(screen.getByText("2 crops here aren't in the plan")).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Add them' }));
    expect(plan().entries).toMatchObject([
      { id: 't' },
      { cultivarId: 'carrot', cropId: 'carrot' },
      { cultivarId: 'basil', cropId: 'basil' },
    ]);
    expect(rows()).toHaveLength(3);
    expect(screen.queryByText(/in the plan/)).toBeNull();
    // The button is gone, so the focus goes somewhere near rather than nowhere.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '2027 plan' }));
  });

  it('counts one in the singular', () => {
    setPlan([TOMATO]);
    garden().sowCell(addTray().id, 0, 0, 'basil');
    show();
    expect(screen.getByText("1 crop here isn't in the plan")).toBeDefined();
    expect(screen.getByRole('button', { name: 'Add it' })).toBeDefined();
  });
});

describe('arming a row', () => {
  const armed = () => [ui().armedCultivarId, ui().armedPlanEntryId];
  const main = (row: HTMLElement) => within(row).getByRole('button', { name: /^Basil/ });
  const button = () => main(rows()[1]);

  it('arms a row in the tray view, by click and by Enter', async () => {
    setPlan([BASIL, LATE_BASIL]);
    const { user } = show('nursery');
    expect(button().getAttribute('aria-pressed')).toBe('false');
    await user.click(button());
    expect(armed()).toEqual(['basil', 'b2']);
    expect(button().getAttribute('aria-pressed')).toBe('true');
    expect(main(rows()[0]).getAttribute('aria-pressed')).toBe('false');
    await user.click(button());
    expect(armed()).toEqual([null, null]);

    for (const key of ['{Enter}', ' ']) {
      act(() => button().focus());
      await user.keyboard(key);
      expect(armed()).toEqual(['basil', 'b2']);
      await user.keyboard(key);
      expect(armed()).toEqual([null, null]);
    }
  });

  it('has no arming in the garden view', () => {
    setPlan([BASIL, LATE_BASIL]);
    show('garden');
    expect(within(rows()[1]).queryByRole('button', { name: /^Basil/ })).toBeNull();
    fireEvent.click(within(rows()[1]).getByText('Basil'));
    expect(armed()).toEqual([null, null]);
  });

  it('still sows when the armed entry has been deleted', async () => {
    setPlan([BASIL, LATE_BASIL]);
    const tray = addTray();
    const { user } = show('nursery');
    await user.click(button());
    act(() => plans().removeEntry(plan().id, 'b2'));
    expect(rows()).toHaveLength(1);
    expect(main(rows()[0]).getAttribute('aria-pressed')).toBe('false');

    // The middle of the first cell. The only tray starts at the origin.
    const { x, y } = trayInteriorOffsetIn(tray);
    const half = tray.cellPitchIn / 2;
    act(() => {
      sowCellGesture.click({ worldX: x + half, worldY: y + half, shift: false, alt: false });
    });
    expect(garden().garden.nursery.seedlings).toMatchObject([
      { cultivarId: 'basil', trayId: tray.id },
    ]);
    expect(lines()[0].slice(0, 2)).toEqual(['Basil', '1 in Tray 1']);
  });
});

describe('collapsing', () => {
  it('stays collapsed after a reload', async () => {
    setPlan([TOMATO]);
    const { user, unmount } = show();
    const heading = () => screen.getByRole('button', { name: '2027 plan' });
    expect(heading().getAttribute('aria-expanded')).toBe('true');
    await user.click(heading());
    expect(heading().getAttribute('aria-expanded')).toBe('false');
    expect(rows()).toEqual([]);
    expect(localStorage.getItem('garden-planner-plan-section')).not.toBeNull();
    unmount();

    const again = show();
    expect(heading().getAttribute('aria-expanded')).toBe('false');
    await user.click(heading());
    expect(rows()).toHaveLength(1);
    again.unmount();
    show();
    expect(heading().getAttribute('aria-expanded')).toBe('true');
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
