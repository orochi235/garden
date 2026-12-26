import { type Climate, EMPTY_CLIMATE, type PlanEntry } from '@eric/planner';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTray, type Tray } from '../../model/nursery';
import { createPlanting, createStructure, createZone, type Structure } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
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
}: {
  beds?: Structure[];
  taken?: ReturnType<typeof inside>[];
  trays?: Tray[];
}) {
  store().loadGarden({
    ...blankGarden(),
    structures: beds,
    plantings: taken,
    nursery: { trays, seedlings: [] },
  });
}

function show(request: Partial<PlaceRequest> = {}) {
  const onClose = vi.fn();
  render(
    <PlaceDialog request={{ kind: 'place', cultivarId: 'tomato', ...request }} onClose={onClose} />,
  );
  return { user: userEvent.setup(), onClose };
}

const picker = () => screen.getByRole<HTMLSelectElement>('combobox');
const chosen = () => picker().selectedOptions[0].textContent;
const options = () =>
  screen
    .getAllByRole<HTMLOptionElement>('option')
    .map((o) => (o.disabled ? `${o.textContent}, disabled` : o.textContent));
const number = () => screen.getByRole<HTMLInputElement>('spinbutton', { name: 'How many' });
const submit = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: /^(Place|Sow)( \d+)?$/ });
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
    expect(why?.textContent).toBe('The plantings layer is locked.');
  });

  it('still sows while plantings are locked', () => {
    load({ trays: [makeTray('Tray 1')] });
    showSection('nursery');
    act(() => useUiStore.getState().setLayerLocked('plantings', true));
    expect(row().disabled).toBe(false);
    expect(screen.queryByText('The plantings layer is locked.')).toBeNull();
  });
});
