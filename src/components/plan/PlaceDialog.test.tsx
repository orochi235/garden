import { type Climate, EMPTY_CLIMATE, type PlanEntry } from '@eric/planner';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeedling, createTray, type Seedling, setCell, type Tray } from '../../model/nursery';
import { createPlanting, createStructure, createZone, type Structure } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { withKnownEndings } from '../../testing/knownEndings';
import { isModalOpen } from '../modal/Modal';
import { PlaceDialog, type PlaceRequest } from './PlaceDialog';
import { PlanSection } from './PlanSection';

// The rows draw their icons on a canvas, which jsdom has none of.
vi.mock('../palette/PaletteItem', async (original) => ({
  ...(await original<typeof import('../palette/PaletteItem')>()),
  SmallPlantIcon: () => null,
}));

const FROSTS: Climate = { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14', zone: '6b' };
const TOMATO: PlanEntry = { id: 't', cultivarId: 'tomato', cropId: 'tomato' };
const LATE_TOMATO: PlanEntry = { ...TOMATO, id: 't2', outdoorDate: '2027-06-15' };

const store = () => useGardenStore.getState();
const plantings = () => store().garden.plantings;
const seedlings = () => store().garden.nursery.seedlings;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 1));
  localStorage.clear();
  usePlanStore.setState({ plans: [], currentPlanId: null });
  useUiStore.getState().reset();
});
afterEach(() => vi.useRealTimers());

function setPlan(entries: PlanEntry[]) {
  usePlanStore.getState().addPlan({
    id: 'p',
    version: 1,
    name: '2027 plan',
    year: 2027,
    orderLeadWeeks: 3,
    climate: FROSTS,
    entries,
  });
}

/** 4 ft × 4 ft, which holds four tomatoes. */
const makeBed = (label: string): Structure =>
  createStructure({ type: 'raised-bed', label, x: 0, y: 0, width: 4, length: 4 });
const makePot = (label: string) =>
  createStructure({ type: 'pot', label, x: 0, y: 0, width: 2, length: 2 });
const makeTray = (label: string, cols = 3) =>
  createTray({ rows: 2, cols, cellSize: 'medium', label });
const inside = (parent: Structure, planEntryId?: string) =>
  createPlanting({ parentId: parent.id, cultivarId: 'tomato', x: 1, y: 1, planEntryId });

function load({
  beds = [],
  taken = [],
  trays = [],
  sown = [],
}: {
  beds?: Structure[];
  taken?: ReturnType<typeof inside>[];
  trays?: Tray[];
  sown?: Seedling[];
}) {
  store().loadGarden({
    ...blankGarden(),
    structures: beds,
    plantings: taken,
    nursery: { trays, seedlings: sown },
  });
}

function showRequest(request: PlaceRequest) {
  const onClose = vi.fn();
  render(<PlaceDialog request={request} onClose={onClose} />);
  return { user: userEvent.setup(), onClose };
}
const show = (request: { kind?: 'place' | 'sow'; planEntryId?: string } = {}) =>
  showRequest({ kind: 'place', cultivarId: 'tomato', ...request });

const picker = () => screen.getByRole<HTMLSelectElement>('combobox');
const chosen = () => picker().selectedOptions[0].textContent;
const options = () =>
  screen
    .getAllByRole<HTMLOptionElement>('option')
    .map((o) => (o.disabled ? `${o.textContent}, disabled` : o.textContent));
const number = () => screen.getByRole<HTMLInputElement>('spinbutton', { name: 'How many' });
const submit = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: /^(Place|Sow|Plant out)( \d+)?$/ });
const note = () => screen.getByRole('status').textContent;

describe('the beds and trays', () => {
  it('lists each bed with how many fit', () => {
    const [pot, bed, full] = [makePot('Pot'), makeBed('Raised Bed 2'), makePot('Full pot')];
    load({ beds: [full, bed, pot], taken: [inside(full)] });
    show();
    expect(screen.getByRole('dialog', { name: 'Place Tomato' })).toBeDefined();
    expect(options()).toEqual([
      'Full pot (no room), disabled',
      'Raised Bed 2 (4 fit)',
      'Pot (1 fits)',
    ]);
    // The first with room.
    expect(chosen()).toBe('Raised Bed 2 (4 fit)');
  });

  it('lists zones, and leaves out exclusion zones and paths', () => {
    store().loadGarden({
      ...blankGarden(),
      structures: [createStructure({ type: 'path', x: 0, y: 0, width: 4, length: 4 })],
      zones: [
        createZone({ label: 'Keep out', x: 0, y: 0, width: 4, length: 4, pattern: 'crosshatch' }),
        createZone({ label: 'Patch', x: 0, y: 0, width: 4, length: 4 }),
      ],
    });
    show();
    expect(options()).toHaveLength(1);
    expect(chosen()).toMatch(/^Patch \(\d+ fit\)$/);
  });

  it('lists each tray with its empty cells', () => {
    const [full, tray] = [makeTray('Tray 1', 1), makeTray('Tray 2')];
    load({ trays: [full, tray] });
    store().fillTray(full.id, 'basil');
    store().sowCell(tray.id, 0, 0, 'basil');
    show({ kind: 'sow' });
    expect(screen.getByRole('dialog', { name: 'Sow Tomato' })).toBeDefined();
    expect(options()).toEqual(['Tray 1 (full), disabled', 'Tray 2 (5 fit)']);
    expect(chosen()).toBe('Tray 2 (5 fit)');
  });

  it('starts on the current tray while it has room', () => {
    const [first, current] = [makeTray('Tray 1'), makeTray('Tray 2')];
    load({ trays: [first, current] });
    useUiStore.getState().setCurrentTrayId(current.id);
    show({ kind: 'sow' });
    expect(chosen()).toBe('Tray 2 (6 fit)');
    cleanup();
    store().fillTray(current.id, 'basil');
    show({ kind: 'sow' });
    expect(chosen()).toBe('Tray 1 (6 fit)');
  });

  it('starts on the selected bed while it has room', () => {
    const beds = [makeBed('Bed 1'), makePot('Pot'), makeBed('Bed 2')];
    load({ beds });
    useUiStore.getState().setSelection([beds[1].id]);
    show();
    expect(chosen()).toBe('Pot (1 fits)');
    cleanup();
    load({ beds, taken: [inside(beds[1])] });
    show();
    expect(chosen()).toBe('Bed 1 (4 fit)');
  });

  it("numbers beds that share a name, and trays that do, in the garden's order", () => {
    const beds = [makePot('Small Pot'), makeBed('Bed'), makePot('Small Pot')];
    const trays = [makeTray('Herbs'), makeTray('Herbs')];
    load({ beds, trays });
    show();
    expect(options()).toEqual(['Small Pot 1 (1 fits)', 'Bed (4 fit)', 'Small Pot 2 (1 fits)']);
    cleanup();
    show({ kind: 'sow' });
    expect(options()).toEqual(['Herbs 1 (6 fit)', 'Herbs 2 (6 fit)']);
  });

  it('says so when there is no bed', () => {
    load({});
    show();
    expect(screen.getByText('Add a bed to your garden first.')).toBeDefined();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Place/ })).toBeNull();
    // One in the footer, which has the focus, and the ×.
    const [, close] = screen.getAllByRole('button', { name: 'Close' });
    expect(document.activeElement).toBe(close);
  });

  it('says so when there is no tray', () => {
    load({ beds: [makeBed('Bed')] });
    show({ kind: 'sow' });
    expect(screen.getByText('Add a tray first.')).toBeDefined();
  });

  it('says so when no bed has room', () => {
    const pot = makePot('Pot');
    load({ beds: [pot], taken: [inside(pot)] });
    show();
    expect(options()).toEqual(['No room, disabled', 'Pot (no room), disabled']);
    expect(note()).toBe('No bed has room for this crop.');
    expect(submit().disabled).toBe(true);
  });

  it('says which of several sowings it is', () => {
    setPlan([TOMATO, LATE_TOMATO]);
    load({ beds: [makeBed('Bed')] });
    show({ planEntryId: 't2' });
    expect(screen.getByText('Transplant outdoors Jun 15')).toBeDefined();
  });
});

describe('placing', () => {
  it('places the number asked for in the chosen bed', async () => {
    const [one, two] = [makeBed('Bed 1'), makeBed('Bed 2')];
    load({ beds: [one, two] });
    const { user, onClose } = show({ planEntryId: 't' });
    await user.selectOptions(picker(), 'Bed 2 (4 fit)');
    await user.clear(number());
    await user.type(number(), '3');
    await user.click(submit());
    expect(plantings()).toHaveLength(3);
    for (const plant of plantings()) {
      expect(plant).toMatchObject({ parentId: two.id, cultivarId: 'tomato', planEntryId: 't' });
    }
    expect(onClose).toHaveBeenCalledOnce();
    store().undo();
    expect(plantings()).toEqual([]);
  });

  it('sows the number asked for in the chosen tray', async () => {
    const tray = makeTray('Tray 1');
    load({ trays: [tray] });
    const { user, onClose } = show({ kind: 'sow', planEntryId: 't' });
    await user.clear(number());
    await user.type(number(), '2{Enter}');
    expect(seedlings()).toMatchObject([
      { trayId: tray.id, row: 0, col: 0, planEntryId: 't' },
      { trayId: tray.id, row: 0, col: 1, planEntryId: 't' },
    ]);
    expect(plantings()).toEqual([]);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it.each(['', '0', '-1', '1.5'])('cannot place %j', (text) => {
    load({ beds: [makeBed('Bed')] });
    const { onClose } = show();
    fireEvent.change(number(), { target: { value: text } });
    expect(submit().disabled).toBe(true);
    expect(note()).toBe('Enter a whole number, 1 or more.');
    fireEvent.submit(submit().form as HTMLFormElement);
    expect(plantings()).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('caps the number at what fits', async () => {
    load({ beds: [makeBed('Bed')] });
    const { user } = show();
    await user.clear(number());
    await user.type(number(), '50');
    expect(note()).toBe('Only 4 fit, so 4 will be placed.');
    await user.click(screen.getByRole('button', { name: 'Place 4' }));
    expect(plantings()).toHaveLength(4);
  });

  it('places nothing on Cancel or Escape', async () => {
    load({ beds: [makeBed('Bed')] });
    const { user, onClose } = show();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(plantings()).toEqual([]);
  });
});

describe('when the crop is in the ground', () => {
  withKnownEndings();
  const PEAS: PlanEntry = { id: 'p', cultivarId: 'peas', cropId: 'peas' };
  const inGround = () => screen.queryByText(/^In the ground/)?.textContent;

  it('says so, and counts what fits then', () => {
    setPlan([PEAS, TOMATO, LATE_TOMATO]);
    const pot = makePot('Pot');
    const peas = createPlanting({ parentId: pot.id, cultivarId: 'peas', x: 1, y: 1 });
    load({ beds: [pot], taken: [peas] });
    show({ planEntryId: 't' });
    expect(inGround()).toBe('In the ground May 4 – about Oct 14');
    expect(options()).toContain('Pot (no room), disabled');
    cleanup();
    // The peas come out about Jun 8.
    show({ planEntryId: 't2' });
    expect(inGround()).toBe('In the ground Jun 15 – about Oct 14');
    expect(options()).toEqual(['Pot (1 fits)']);
  });

  it('says only when it goes in where nothing ends it, and nothing without a plan', () => {
    load({ beds: [makePot('Pot')] });
    show();
    expect(inGround()).toBeUndefined();
    cleanup();
    setPlan([
      { ...TOMATO, id: 'k', cultivarId: 'kale', cropId: 'kale', outdoorDate: '2027-04-01' },
    ]);
    showRequest({ kind: 'place', cultivarId: 'kale', planEntryId: 'k' });
    expect(inGround()).toBe('In the ground from Apr 1');
  });
});

describe('the number it starts with', () => {
  it('is four, or what fits', async () => {
    load({ beds: [makePot('Pot')], trays: [makeTray('Tray 1')] });
    show();
    expect(number().value).toBe('1');
    act(() => store().loadGarden({ ...store().garden, structures: [makeBed('Bed')] }));
    fireEvent.change(picker(), { target: { value: store().garden.structures[0].id } });
    expect(number().value).toBe('4');
  });

  it('is what the sowing lacks at this stage', () => {
    setPlan([TOMATO]);
    const bed = { ...makeBed('Bed'), width: 12, length: 12 };
    const tray = makeTray('Tray 1', 5);
    load({ beds: [bed], taken: [inside(bed, 't')], trays: [tray] });
    store().sowMany(tray.id, 'tomato', 8, 't');
    show({ planEntryId: 't' });
    expect(number().value).toBe('7');
  });

  it('is the planned plants still to sow, in the tray view', () => {
    setPlan([TOMATO]);
    const bed = { ...makeBed('Bed'), width: 12, length: 12 };
    const tray = makeTray('Tray 1', 5);
    load({ beds: [bed], trays: [tray] });
    store().placeMany(bed.id, 'tomato', 9, 't');
    store().sowMany(tray.id, 'tomato', 3, 't');
    show({ kind: 'sow', planEntryId: 't' });
    expect(number().value).toBe('6');
  });
});

describe('a garden that changes while it is open', () => {
  it('follows the free space', () => {
    const bed = makeBed('Bed');
    load({ beds: [bed] });
    show();
    act(() => void store().placeMany(bed.id, 'tomato', 3));
    expect(chosen()).toBe('Bed (1 fits)');
    expect(submit().textContent).toBe('Place 1');
    act(() => void store().placeMany(bed.id, 'tomato', 1));
    expect(chosen()).toBe('Bed (no room)');
    expect(note()).toBe('Bed has no room left.');
    expect(submit().disabled).toBe(true);
    act(() => store().undo());
    expect(submit().textContent).toBe('Place 1');
  });

  it('places nothing in a bed that is gone, until another is chosen', async () => {
    const [one, two] = [makeBed('Bed 1'), makeBed('Bed 2')];
    load({ beds: [one, two] });
    const { user, onClose } = show();
    act(() => store().removeStructure(one.id));
    expect(options()).toEqual(['Choose a bed, disabled', 'Bed 2 (4 fit)']);
    expect(note()).toBe('Choose a bed.');
    expect(submit().disabled).toBe(true);
    fireEvent.submit(submit().form as HTMLFormElement);
    expect(plantings()).toEqual([]);
    expect(onClose).not.toHaveBeenCalled();

    await user.selectOptions(picker(), 'Bed 2 (4 fit)');
    await user.click(submit());
    expect(plantings()).toHaveLength(4);
  });

  it('asks for a bed once the last is gone', () => {
    const bed = makeBed('Bed');
    load({ beds: [bed] });
    show();
    act(() => store().removeStructure(bed.id));
    expect(screen.getByText('Add a bed to your garden first.')).toBeDefined();
    const [, close] = screen.getAllByRole('button', { name: 'Close' });
    expect(document.activeElement).toBe(close);
  });
});

describe('from a row of the plan', () => {
  const row = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Place Tomato…' });
  function showSection(view: 'garden' | 'nursery') {
    setPlan([TOMATO]);
    act(() => useUiStore.getState().setAppMode(view));
    render(<PlanSection view={view} onDragBegin={vi.fn()} />);
    return userEvent.setup();
  }

  it('works by keyboard alone, and returns the focus to the row', async () => {
    load({ beds: [makeBed('Bed')] });
    const user = showSection('garden');
    while (document.activeElement !== row()) await user.tab();
    await user.keyboard('{Enter}');
    expect(isModalOpen()).toBe(true);
    expect(document.activeElement).toBe(picker());
    await user.tab();
    expect(document.activeElement).toBe(number());
    await user.clear(number());
    await user.keyboard('2{Enter}');
    expect(isModalOpen()).toBe(false);
    expect(document.activeElement).toBe(row());
    expect(plantings()).toHaveLength(2);
    expect(plantings()[0].planEntryId).toBe('t');

    await user.keyboard('{Enter}');
    expect(isModalOpen()).toBe(true);
    await user.keyboard('{Escape}');
    expect(isModalOpen()).toBe(false);
    expect(document.activeElement).toBe(row());
    expect(plantings()).toHaveLength(2);
  });

  it('sows in the tray view', async () => {
    load({ beds: [makeBed('Bed')], trays: [makeTray('Tray 1')] });
    const user = showSection('nursery');
    await user.click(row());
    expect(options()).toEqual(['Tray 1 (6 fit)']);
    await user.click(submit());
    expect(seedlings()).toHaveLength(4);
    expect(seedlings()[0].planEntryId).toBe('t');
  });

  it('is disabled while plantings are locked, and says why', () => {
    load({ beds: [makeBed('Bed')], trays: [makeTray('Tray 1')] });
    showSection('garden');
    expect(row().disabled).toBe(false);
    act(() => useUiStore.getState().setLayerLocked('plantings', true));
    expect(row().disabled).toBe(true);
    const why = document.getElementById(row().getAttribute('aria-describedby') ?? '');
    expect(why?.textContent).toBe('The plants layer is locked.');
  });

  it('still sows while plantings are locked', () => {
    load({ trays: [makeTray('Tray 1')] });
    showSection('nursery');
    act(() => useUiStore.getState().setLayerLocked('plantings', true));
    expect(row().disabled).toBe(false);
    expect(screen.queryByText('The plants layer is locked.')).toBeNull();
  });
});

describe('planting out', () => {
  /** A tray with a seedling of each of these in turn. */
  function sownTray(label: string, cultivarIds: string[], planEntryId?: string) {
    let tray = createTray({ rows: 1, cols: 12, cellSize: 'medium', label });
    const sown = cultivarIds.map((cultivarId, col) =>
      createSeedling({ cultivarId, trayId: tray.id, row: 0, col, planEntryId }),
    );
    for (const [col, { id }] of sown.entries()) {
      tray = setCell(tray, 0, col, { state: 'sown', seedlingId: id });
    }
    return { tray, sown, ids: sown.map((s) => s.id) };
  }
  const tomatoes = (count: number) => Array.from({ length: count }, () => 'tomato');
  const showOut = (seedlingIds: string[]) => showRequest({ kind: 'plant-out', seedlingIds });
  const bigBed = (label: string) => ({ ...makeBed(label), width: 12, length: 12 });

  it('says how many fit before anything moves', async () => {
    const { tray, sown, ids } = sownTray('Tray 1', tomatoes(12));
    load({ beds: [bigBed('Big'), { ...makeBed('Bed 2'), length: 8 }], trays: [tray], sown });
    const { user, onClose } = showOut(ids);
    expect(screen.getByRole('dialog', { name: 'Plant out Tomato (12)' })).toBeDefined();
    expect(options()).toEqual(['Big (all 12 fit)', 'Bed 2 (8 of 12 fit)']);
    expect([number().value, submit().textContent, note()]).toEqual(['12', 'Plant out 12', '']);

    await user.selectOptions(picker(), 'Bed 2 (8 of 12 fit)');
    expect(note()).toBe('8 of 12 fit. The other 4 stay in the tray.');
    expect([number().value, submit().textContent]).toEqual(['8', 'Plant out 8']);
    expect([plantings().length, seedlings().length]).toEqual([0, 12]);

    await user.click(submit());
    expect([plantings().length, seedlings().length]).toEqual([8, 4]);
    expect(plantings()[0]).toMatchObject({ plantedOn: '2027-01-01' });
    expect(onClose).toHaveBeenCalledOnce();
    expect(useUiStore.getState().notice).toEqual({
      text: '8 planted in Bed 2',
      plantIds: plantings().map((p) => p.id),
    });
  });

  it('moves fewer when asked, and no more than there are or than fit', async () => {
    const { tray, sown, ids } = sownTray('Tray 1', tomatoes(6));
    load({ beds: [bigBed('Big'), makeBed('Small')], trays: [tray], sown });
    const { user } = showOut(ids);
    const type = async (text: string) => {
      await user.clear(number());
      await user.type(number(), text);
      return [note(), submit().textContent];
    };
    expect(await type('50')).toEqual(['There are only 6, so 6 will be planted.', 'Plant out 6']);
    expect(await type('5')).toEqual(['The other one stays in its tray.', 'Plant out 5']);
    expect(await type('0')).toEqual(['Enter a whole number, 1 or more.', 'Plant out']);
    expect(submit().disabled).toBe(true);
    await user.selectOptions(picker(), 'Small (4 of 6 fit)');
    expect(await type('50')).toEqual([
      'Only 4 fit, so 4 will be planted. The other 2 stay in the tray.',
      'Plant out 4',
    ]);
    await type('2');
    await user.click(submit());
    expect(seedlings().map((s) => s.id)).toEqual(ids.slice(2));
  });

  it('counts the places of planned plants of the same sowing as room, and starts with them', () => {
    setPlan([TOMATO, LATE_TOMATO]);
    const [first, pot, late] = [makeBed('First'), makePot('Pot'), makePot('Late')];
    const { tray, sown, ids } = sownTray('Tray 1', ['tomato'], 't');
    load({
      beds: [first, pot, late],
      taken: [inside(pot, 't'), inside(late, 't2')],
      trays: [tray],
      sown,
    });
    showOut(ids);
    expect(options()).toEqual(['First (1 fits)', 'Pot (1 fits)', 'Late (no room), disabled']);
    expect(chosen()).toBe('Pot (1 fits)');
    // Which of the two sowings these are.
    expect(screen.getByText(/^Transplant outdoors/).textContent).not.toContain('Jun 15');
  });

  it('counts a planned place only once what stands there is out', () => {
    setPlan([TOMATO]);
    const pots = [makePot('Clear'), makePot('Taken')];
    const [clear, taken] = pots;
    const { tray, sown, ids } = sownTray('Tray 1', tomatoes(2), 't');
    const basil = createPlanting({ parentId: taken.id, cultivarId: 'basil', x: 1, y: 1 });
    load({
      beds: pots,
      taken: [inside(clear, 't'), { ...basil, plantedOn: '2026-12-01' }, inside(taken, 't')],
      trays: [tray],
      sown,
    });
    showOut(ids);
    expect(options()).toEqual(['Clear (1 of 2 fits)', 'Taken (no room), disabled']);
  });

  it('starts on the selected bed before one with places planned', () => {
    const [first, pot, other] = [makeBed('First'), makePot('Pot'), makePot('Other')];
    const { tray, sown, ids } = sownTray('Tray 1', ['tomato']);
    load({ beds: [first, pot, other], taken: [inside(pot)], trays: [tray], sown });
    useUiStore.getState().setSelection([other.id]);
    showOut(ids);
    expect(chosen()).toBe('Other (1 fits)');
  });

  it('says which of two beds with one name it planted', async () => {
    const { tray, sown, ids } = sownTray('Tray 1', ['tomato']);
    load({ beds: [makePot('Small Pot'), makePot('Small Pot')], trays: [tray], sown });
    const { user } = showOut(ids);
    await user.selectOptions(picker(), 'Small Pot 2 (1 fits)');
    await user.click(submit());
    expect(useUiStore.getState().notice?.text).toBe('1 planted in Small Pot 2');
  });

  it('counts seedlings of several crops together, and moves as many as it says', async () => {
    const crops = Array.from({ length: 12 }, (_, i) => ['zucchini', 'tomato', 'basil'][i % 3]);
    const { tray, sown, ids } = sownTray('Tray 1', crops);
    load({ beds: [makeBed('Bed')], trays: [tray], sown });
    const { user } = showOut(ids);
    expect(screen.getByRole('dialog', { name: 'Plant out 12 seedlings' })).toBeDefined();
    const count = Number(number().value);
    expect(count).toBeGreaterThan(1);
    expect(count).toBeLessThan(12);
    await user.clear(number());
    await user.type(number(), `${count - 1}`);
    await user.click(submit());
    expect([plantings().length, seedlings().length]).toEqual([count - 1, 13 - count]);
  });

  it('says that seedlings of several trays stay in theirs', () => {
    const [a, b] = [sownTray('A', tomatoes(4)), sownTray('B', tomatoes(4))];
    load({ beds: [makeBed('Bed')], trays: [a.tray, b.tray], sown: [...a.sown, ...b.sown] });
    showOut([...a.ids, ...b.ids]);
    expect(note()).toBe('4 of 8 fit. The other 4 stay in their trays.');
  });

  it('says so when there is no bed, or none with room', () => {
    const { tray, sown, ids } = sownTray('Tray 1', ['tomato']);
    load({ trays: [tray], sown });
    showOut(ids);
    expect(screen.getByText('Add a bed to your garden first.')).toBeDefined();
    cleanup();
    const pot = makePot('Pot');
    load({
      beds: [pot],
      taken: [{ ...inside(pot), plantedOn: '2026-12-01' }],
      trays: [tray],
      sown,
    });
    showOut(ids);
    expect(note()).toBe('No bed has room for these seedlings.');
    expect(submit().disabled).toBe(true);
  });

  it('closes the dialog when its bed or its seedlings are gone', () => {
    const { tray, sown, ids } = sownTray('Tray 1', tomatoes(2));
    const beds = [makeBed('Bed 1'), makeBed('Bed 2')];
    load({ beds, trays: [tray], sown });
    const byBed = showOut(ids);
    act(() => store().removeStructure(beds[1].id));
    act(() => store().clearCell(tray.id, 0, 0));
    expect(byBed.onClose).not.toHaveBeenCalled();
    expect(number().value).toBe('1');
    act(() => store().removeStructure(beds[0].id));
    expect(byBed.onClose).toHaveBeenCalled();
    expect([plantings().length, seedlings().length]).toEqual([0, 1]);
    cleanup();

    load({ beds, trays: [tray], sown });
    const bySeedlings = showOut(ids);
    act(() => store().removeTray(tray.id));
    expect(bySeedlings.onClose).toHaveBeenCalled();
    expect(plantings()).toEqual([]);
  });

  describe('from a row of the plan', () => {
    const plantOut = () =>
      screen.queryByRole<HTMLButtonElement>('button', { name: 'Plant out Tomato…' });
    function showSection(view: 'garden' | 'nursery' = 'garden') {
      act(() => useUiStore.getState().setAppMode(view));
      render(<PlanSection view={view} onDragBegin={vi.fn()} />);
      return userEvent.setup();
    }

    it('offers it on a garden row whose crop has seedlings, oldest tray first', async () => {
      setPlan([TOMATO, { id: 'b', cultivarId: 'basil', cropId: 'basil' }]);
      const [a, b] = [sownTray('A', tomatoes(3)), sownTray('B', ['basil', ...tomatoes(3)])];
      // Sown in the other order.
      load({ beds: [makeBed('Bed')], trays: [a.tray, b.tray], sown: [...b.sown, ...a.sown] });
      const user = showSection();
      await user.click(plantOut() as HTMLElement);
      expect(screen.getByRole('dialog', { name: 'Plant out Tomato (6)' })).toBeDefined();
      await user.click(submit());
      expect(
        seedlings()
          .map((s) => s.id)
          .toSorted(),
      ).toEqual([b.ids[0], b.ids[2], b.ids[3]].toSorted());
      expect(document.activeElement).toBe(plantOut());
    });

    it('is not on a row without seedlings, nor in the tray view', () => {
      setPlan([TOMATO]);
      const { tray, sown } = sownTray('Tray 1', ['basil', 'tomato']);
      load({ beds: [makeBed('Bed')], trays: [tray], sown: sown.slice(0, 1) });
      showSection();
      expect(plantOut()).toBeNull();
      cleanup();
      load({ beds: [makeBed('Bed')], trays: [tray], sown });
      showSection('nursery');
      expect(plantOut()).toBeNull();
    });

    it('goes back to "Place…" once every seedling has moved', async () => {
      setPlan([TOMATO]);
      const { tray, sown } = sownTray('Tray 1', ['tomato']);
      load({ beds: [makeBed('Bed')], trays: [tray], sown });
      const user = showSection();
      act(() => plantOut()?.focus());
      await user.keyboard('{Enter}');
      expect(document.activeElement).toBe(picker());
      await user.tab();
      await user.keyboard('{Enter}');
      expect(isModalOpen()).toBe(false);
      expect(plantings()).toHaveLength(1);
      expect(plantOut()).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Place Tomato…' }));
    });

    it('is disabled while plantings are locked, and says why', () => {
      setPlan([TOMATO]);
      const { tray, sown } = sownTray('Tray 1', ['tomato']);
      load({ beds: [makeBed('Bed')], trays: [tray], sown });
      showSection();
      act(() => useUiStore.getState().setLayerLocked('plantings', true));
      const button = plantOut();
      expect(button?.disabled).toBe(true);
      const why = document.getElementById(button?.getAttribute('aria-describedby') ?? '');
      expect(why?.textContent).toBe('The plants layer is locked.');
    });
  });
});
