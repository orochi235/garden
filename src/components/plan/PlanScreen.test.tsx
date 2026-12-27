import { type Climate, createPlan, EMPTY_CLIMATE, type Plan, serializePlan } from '@eric/planner';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeedling, createTray } from '../../model/nursery';
import { createPlanting, createStructure, type Garden } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { withKnownEndings } from '../../testing/knownEndings';
import { PlanScreen } from './PlanScreen';

const files = vi.hoisted(() => ({ openPlanFile: vi.fn(), downloadPlan: vi.fn() }));
vi.mock('../../utils/planFile', () => files);

withKnownEndings();

const FROSTS: Climate = { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14', zone: '6b' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 1));
  localStorage.clear();
  usePlanStore.setState({ plans: [], currentPlanId: null });
  useGardenStore.getState().reset();
  useUiStore.getState().reset();
  useUiStore.getState().setPlanOpen(true);
  files.openPlanFile.mockReset();
  files.downloadPlan.mockReset();
});

afterEach(() => vi.useRealTimers());

const store = () => usePlanStore.getState();
const current = (): Plan => {
  const plan = store().plans.find((p) => p.id === store().currentPlanId);
  if (!plan) throw new Error('no current plan');
  return plan;
};

/** The screen, with the panel that "Show" sends the focus to. */
function Page() {
  const panel = useRef<HTMLDivElement>(null);
  return (
    <>
      <PlanScreen returnFocus={panel} />
      <div ref={panel} tabIndex={-1} data-testid="panel" />
    </>
  );
}

/** A stored plan with these crops, then the screen. */
function setup({ climate = FROSTS, crops = [] }: { climate?: Climate; crops?: string[] } = {}) {
  const plan = store().createPlan();
  store().updatePlan(plan.id, { climate });
  store().addEntries(
    plan.id,
    crops.map((cultivarId) => ({ cultivarId, cropId: cultivarId.split('.')[0] })),
  );
  const view = render(<Page />);
  return { user: userEvent.setup(), ...view };
}

const card = (name: string) => screen.getByRole('article', { name });
const rows = (name: string) =>
  within(card(name))
    .getAllByRole('listitem')
    .map((row) => row.textContent)
    .filter((text) => !text?.startsWith('Out of the ground'));
const dateInput = (name: string, label = 'Transplant outdoors date') =>
  within(card(name)).getByLabelText<HTMLInputElement>(label);
const choose = (input: HTMLInputElement, value: string) =>
  fireEvent.change(input, { target: { value } });

const TOMATO = 'Tomato, Roma';
const ON_TIME = [
  'Order seedsFeb 163 weeks before sowing',
  'Sow indoorsMar 98 weeks before transplant (Feb 23 to Apr 6)',
  'Harden offApr 271 week before transplant',
  'Transplant outdoors2 weeks after last frost (Apr 20 to May 8)',
];

describe('opening the screen', () => {
  it('creates a plan for the default year and shows the climate form', () => {
    render(<Page />);
    expect(store().plans).toHaveLength(1);
    expect(current().year).toBe(2027);
    expect(screen.getByRole('dialog', { name: 'Season plan' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Use my location' })).toBeDefined();
  });

  it('summarizes a climate already set, and expands it on request', async () => {
    const { user } = setup({
      climate: { ...FROSTS, source: 'location', placeLabel: 'BOSTON LOGAN INTL AP, MA US' },
    });
    expect(screen.queryByRole('button', { name: 'Use my location' })).toBeNull();
    const summary = screen.getByRole('button', {
      name: 'Boston Logan Intl AP · Last frost Apr 20 · First frost Oct 14 · Zone 6b',
    });
    await user.click(summary);
    expect(screen.getByRole('button', { name: 'Use my location' })).toBeDefined();
  });

  it('says in the summary when the frost dates are a zone estimate', () => {
    setup({ climate: { ...FROSTS, source: 'zone' } });
    const summary = 'Last frost Apr 20 · First frost Oct 14 · estimated from zone · Zone 6b';
    expect(screen.getByRole('button', { name: new RegExp(summary) })).toBeDefined();
  });

  it('opens the climate form when asked for, and only that once', () => {
    useUiStore.getState().openPlan('climate');
    const { unmount } = setup({ climate: FROSTS });
    expect(screen.getByRole('button', { name: 'Use my location' })).toBeDefined();
    // Another plan opens as usual, and so does the screen the next time.
    act(() => void store().copyToYear(current().id, 2028));
    expect(screen.queryByRole('button', { name: 'Use my location' })).toBeNull();
    unmount();
    render(<Page />);
    expect(screen.queryByRole('button', { name: 'Use my location' })).toBeNull();
  });

  it('opens the crop search when asked for, and only that once', () => {
    useUiStore.getState().openPlan('crops');
    const { unmount } = setup();
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Search crops' }));
    unmount();
    render(<Page />);
    expect(screen.queryByRole('combobox', { name: 'Search crops' })).toBeNull();
  });

  it('closes on Escape', async () => {
    const { user } = setup();
    await user.keyboard('{Escape}');
    expect(useUiStore.getState().planOpen).toBe(false);
  });
});

describe('adding crops', () => {
  it('adds a searched crop and shows its steps in date order with each basis', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: '+ Add crops' }));
    await user.type(screen.getByRole('combobox', { name: 'Search crops' }), 'roma');
    await user.click(screen.getByRole('option', { name: TOMATO }));
    expect(rows(TOMATO)).toEqual(ON_TIME);
    expect(dateInput(TOMATO).value).toBe('2027-05-04');
    // Stays open for the next crop.
    expect(screen.getByRole('combobox', { name: 'Search crops' })).toBeDefined();
  });

  it('adds the highlighted result on Enter, and Escape closes only the search', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: '+ Add crops' }));
    await user.type(screen.getByRole('combobox', { name: 'Search crops' }), 'tomato, roma');
    await user.keyboard('{ArrowDown}{ArrowUp}{Enter}{Enter}');
    expect(current().entries.map((e) => e.cultivarId)).toEqual(['tomato.roma', 'tomato.roma']);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('combobox', { name: 'Search crops' })).toBeNull();
    expect(useUiStore.getState().planOpen).toBe(true);
    await user.keyboard('{Escape}');
    expect(useUiStore.getState().planOpen).toBe(false);
  });

  it('offers each cultivar once, though the collection repeats the database', async () => {
    const { getCultivar } = await import('../../model/cultivars');
    const roma = getCultivar('tomato.roma');
    if (!roma) throw new Error('no roma');
    useGardenStore
      .getState()
      .setCollection([roma, { ...roma, id: 'custom.mine', name: 'Tomato, Mine' }]);
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: '+ Add crops' }));
    await user.type(screen.getByRole('combobox', { name: 'Search crops' }), 'tomato, ');
    expect(screen.getAllByRole('option', { name: TOMATO })).toHaveLength(1);
    expect(screen.getByRole('option', { name: 'Tomato, Mine' })).toBeDefined();
  });

  it("keeps to the built-in cultivar when the collection's copy of it differs", async () => {
    const { getCultivar } = await import('../../model/cultivars');
    const roma = getCultivar('tomato.roma');
    if (!roma) throw new Error('no roma');
    useGardenStore.getState().setCollection([{ ...roma, name: 'Tomato, Old copy' }]);
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: '+ Add crops' }));
    await user.type(screen.getByRole('combobox', { name: 'Search crops' }), 'tomato, ');
    expect(screen.queryByRole('option', { name: 'Tomato, Old copy' })).toBeNull();
    expect(screen.getAllByRole('option', { name: TOMATO })).toHaveLength(1);
  });

  it("offers a custom cultivar with no name by its species' name", async () => {
    useGardenStore
      .getState()
      .setCollection([{ id: 'tomato.mine', speciesId: 'tomato', color: '#123456' } as never]);
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: '+ Add crops' }));
    await user.type(screen.getByRole('combobox', { name: 'Search crops' }), 'tomato');
    // This one, and the built-in tomato.
    const [mine] = screen.getAllByRole('option', { name: 'Tomato' });
    await user.click(mine);
    expect(current().entries.map((e) => e.cultivarId)).toEqual(['tomato.mine']);
  });

  it('names a missing cultivar by its species, or by its id when that is unknown too', async () => {
    const plan = store().createPlan();
    store().updatePlan(plan.id, { climate: FROSTS });
    store().addEntries(plan.id, [
      { cultivarId: 'tomato.gone', cropId: 'tomato' },
      { cultivarId: 'x.gone', cropId: 'nothing' },
    ]);
    const user = userEvent.setup();
    render(<Page />);
    expect(card('Tomato')).toBeDefined();
    expect(card('x.gone')).toBeDefined();
    await user.click(screen.getByRole('tab', { name: 'By date' }));
    expect(screen.getAllByText('· Tomato').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('tab', { name: 'Calendar' }));
    expect(screen.getAllByTitle('Tomato · Order seeds').length).toBeGreaterThan(0);
  });
});

describe('where a crop is', () => {
  const ui = () => useUiStore.getState();
  const garden = () => useGardenStore.getState().garden;

  /** One bed and two trays, with a plant for each id, linked to an entry where one is given. */
  function plant({
    bed = [],
    tray = [],
  }: Partial<Record<'bed' | 'tray', { id: string; cultivarId: string; planEntryId?: string }[]>>) {
    const structure = {
      ...createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 8 }),
      label: 'Raised Bed 2',
    };
    const trays = ['Tray 1', 'Tray 2'].map((label, i) => ({
      ...createTray({ rows: 2, cols: 3, cellSize: 'medium', label }),
      id: `t${i + 1}`,
    }));
    act(() =>
      useGardenStore.getState().loadGarden({
        ...blankGarden(),
        structures: [structure],
        plantings: bed.map((p, i) => ({
          ...createPlanting({ ...p, parentId: structure.id, x: 1, y: 1 + i }),
          id: p.id,
        })),
        nursery: {
          trays,
          seedlings: tray.map((s, col) => ({
            ...createSeedling({ ...s, trayId: 't2', row: 0, col }),
            id: s.id,
          })),
        },
      }),
    );
  }

  const roma = (id: string) => ({ id, cultivarId: 'tomato.roma' });
  const showButton = (name: string) => within(card(name)).queryByRole('button', { name: /^Show/ });

  it('says where a crop is, and "not placed" when it is nowhere', () => {
    setup({ crops: ['tomato.roma', 'carrot'] });
    plant({ bed: [roma('p1')], tray: [roma('s1'), roma('s2')] });
    expect(within(card(TOMATO)).getByText('2 in Tray 2 · 1 planned in Raised Bed 2')).toBeDefined();
    expect(within(card('Carrot')).getByText('not placed')).toBeDefined();
    expect(showButton(TOMATO)).not.toBeNull();
    expect(showButton('Carrot')).toBeNull();
  });

  it('shows the plants in the garden when some are in a bed', async () => {
    const { user } = setup({ crops: ['tomato.roma', 'carrot'] });
    plant({
      bed: [roma('p1'), { id: 'c1', cultivarId: 'carrot' }, roma('p2')],
      tray: [roma('s1')],
    });
    act(() => ui().setAppMode('nursery'));
    await user.click(screen.getByRole('button', { name: 'Show Tomato, Roma' }));
    expect(ui()).toMatchObject({
      planOpen: false,
      appMode: 'garden',
      selectedIds: ['p1', 'p2'],
    });
    // Whose controls are for those plants.
    expect(document.activeElement).toBe(screen.getByTestId('panel'));
  });

  it('shows the plants in their tray when all are seedlings', async () => {
    const { user } = setup({ crops: ['tomato.roma'] });
    plant({ tray: [roma('s1'), roma('s2')] });
    await user.click(screen.getByRole('button', { name: 'Show Tomato, Roma' }));
    expect(ui()).toMatchObject({
      planOpen: false,
      appMode: 'nursery',
      currentTrayId: 't2',
      selectedIds: ['s1', 's2'],
    });
  });

  it('shows only its own plants for each of two sowings, and names them apart', async () => {
    const { user } = setup({ crops: ['tomato.roma', 'tomato.roma'] });
    const [first, second] = current().entries;
    act(() => store().updateEntry(current().id, second.id, { outdoorDate: '2027-06-15' }));
    plant({
      bed: [
        { ...roma('p1'), planEntryId: first.id },
        { ...roma('p2'), planEntryId: second.id },
      ],
    });
    expect(
      screen.getByRole('button', { name: 'Show Tomato, Roma, Transplant outdoors May 4' }),
    ).toBeDefined();
    await user.click(
      screen.getByRole('button', { name: 'Show Tomato, Roma, Transplant outdoors Jun 15' }),
    );
    expect(ui().selectedIds).toEqual(['p2']);
  });

  it('removes a crop without asking, and leaves its plants', async () => {
    const { user } = setup({ crops: ['tomato.roma'] });
    plant({ bed: [roma('p1')], tray: [roma('s1')] });
    const before = garden();
    await user.click(within(card(TOMATO)).getByRole('button', { name: 'Remove' }));
    expect(current().entries).toEqual([]);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(garden()).toBe(before);
    expect(garden().plantings.map((p) => p.id)).toEqual(['p1']);
    expect(garden().nursery.seedlings.map((s) => s.id)).toEqual(['s1']);
  });
});

describe('the outdoor date', () => {
  it('moves every step before it, and resets to the ideal date', async () => {
    const { user } = setup({ crops: ['tomato.roma'] });
    expect(screen.queryByRole('button', { name: 'Reset to ideal date' })).toBeNull();
    choose(dateInput(TOMATO), '2027-05-07');
    expect(current().entries[0].outdoorDate).toBe('2027-05-07');
    expect(rows(TOMATO)).toEqual([
      'Order seedsFeb 193 weeks before sowing',
      'Sow indoorsMar 128 weeks before transplant (Feb 26 to Apr 9)',
      'Harden offApr 301 week before transplant',
      'Transplant outdoorsyour date (Apr 20 to May 8)Reset to ideal date',
    ]);
    await user.click(screen.getByRole('button', { name: 'Reset to ideal date' }));
    expect(current().entries[0].outdoorDate).toBeUndefined();
    expect(rows(TOMATO)).toEqual(ON_TIME);
    expect(dateInput(TOMATO).value).toBe('2027-05-04');
  });

  it('resets when the field is cleared', () => {
    setup({ crops: ['tomato.roma'] });
    choose(dateInput(TOMATO), '2027-05-07');
    choose(dateInput(TOMATO), '');
    expect(current().entries[0].outdoorDate).toBeUndefined();
    expect(dateInput(TOMATO).value).toBe('2027-05-04');
  });

  it('shows the ideal date again when an untouched one is cleared', () => {
    setup({ crops: ['tomato.roma'] });
    choose(dateInput(TOMATO), '');
    expect(current().entries[0].outdoorDate).toBeUndefined();
    expect(dateInput(TOMATO).value).toBe('2027-05-04');
  });

  it('changes nothing while the date is incomplete', () => {
    setup({ crops: ['tomato.roma'] });
    choose(dateInput(TOMATO), '2027-05-07');
    const input = dateInput(TOMATO);
    // A half-typed date reads as '', with badInput to tell it from a cleared one.
    Object.defineProperty(input, 'validity', { configurable: true, value: { badInput: true } });
    choose(input, '');
    expect(current().entries[0].outdoorDate).toBe('2027-05-07');
    fireEvent.blur(input);
    expect(input.value).toBe('2027-05-07');
  });

  it('ignores a year still being typed', () => {
    setup({ crops: ['tomato.roma'] });
    choose(dateInput(TOMATO), '0202-05-07');
    expect(current().entries[0].outdoorDate).toBeUndefined();
  });
});

describe('the day out of the ground', () => {
  const out = (name: string) => dateInput(name, 'Out of the ground date');
  const outRow = (name: string) => out(name).closest('li')?.textContent;

  it('is an estimate, until a date is set by hand', async () => {
    const { user } = setup({ crops: ['peas'] });
    expect(out('Peas').value).toBe('2027-06-08');
    expect(outRow('Peas')).toBe('Out of the ground about11 weeks after sowing');
    choose(out('Peas'), '2027-06-01');
    expect(outRow('Peas')).toBe('Out of the groundyour dateReset to estimate');
    // The estimate follows the day it goes in.
    await user.click(screen.getByRole('button', { name: 'Reset to estimate' }));
    choose(dateInput('Peas', 'Sow outdoors date'), '2027-03-30');
    expect(out('Peas').value).toBe('2027-06-15');
  });

  it('says that a crop stays, and that a date is too early', () => {
    setup({ crops: ['kale', 'peas'] });
    expect(outRow('Kale')).toBe('Out of the groundStays until you say');
    choose(out('Peas'), '2027-02-01');
    // The field keeps what is typed until it is left.
    fireEvent.blur(out('Peas'));
    expect(out('Peas').value).toBe('2027-06-08');
    expect(outRow('Peas')).toContain('so it isn’t used');
  });

  it('is absent with no date to count from, and left out of a copy to a new year', async () => {
    const { user } = setup({ crops: ['peas'] });
    choose(out('Peas'), '2027-06-01');
    await user.click(screen.getByRole('button', { name: 'Copy to a new year' }));
    expect(current().entries[0]).not.toHaveProperty('outDate');
    act(() => store().updatePlan(current().id, { climate: EMPTY_CLIMATE }));
    expect(within(card('Peas')).queryByLabelText('Out of the ground date')).toBeNull();
  });

  it('says how many plants have dates of their own', () => {
    setup({ crops: ['peas'] });
    const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    const at = { parentId: bed.id, y: 1, cultivarId: 'peas' };
    const planted = createPlanting({ ...at, x: 1, plantedOn: '2026-12-01' });
    const finished = createPlanting({ ...at, x: 2, plantedOn: '2026-12-01', outOn: '2027-01-02' });
    const garden = { ...blankGarden(), structures: [bed] };
    const load = (...plantings: Garden['plantings']) =>
      act(() => useGardenStore.getState().loadGarden({ ...garden, plantings }));
    load(createPlanting({ ...at, x: 3 }));
    expect(outRow('Peas')).not.toContain('own dates');
    load(planted);
    expect(outRow('Peas')).toContain('The planted one keeps its own dates.');
    load(planted, finished);
    expect(outRow('Peas')).toContain('2 planted ones keep their own dates.');
  });
});

describe('the method', () => {
  it('is offered only for crops with more than one', async () => {
    const { user } = setup({ crops: ['tomato.roma', 'carrot'] });
    expect(within(card('Carrot')).queryByLabelText('Method')).toBeNull();
    const method = within(card(TOMATO)).getByLabelText('Method');
    await user.selectOptions(method, 'direct');
    expect(current().entries[0].method).toBe('direct');
    expect(rows(TOMATO)[1]).toContain('Sow outdoors');
    // The default is not stored.
    await user.selectOptions(method, 'indoors');
    expect(current().entries[0].method).toBeUndefined();
  });
});

describe('flags', () => {
  const note = (name: string, text: string) => within(card(name)).getByText(text);

  it('asks for a date where there is no frost date, and takes one', () => {
    setup({ climate: { ...EMPTY_CLIMATE, frostPattern: 'frost-free' }, crops: ['tomato.roma'] });
    note(TOMATO, "Set a planting date to see this crop's schedule.");
    const input = dateInput(TOMATO, 'Planting date');
    expect(input.value).toBe('');
    choose(input, '2027-03-01');
    expect(rows(TOMATO)).toHaveLength(4);
    expect(dateInput(TOMATO).value).toBe('2027-03-01');
    // The same field, so typing is not interrupted.
    expect(dateInput(TOMATO)).toBe(input);
  });

  it('warns of a date outside the window', () => {
    setup({ crops: ['tomato.roma'] });
    choose(dateInput(TOMATO), '2027-04-10');
    expect(note(TOMATO, 'Outside the usual window for your frost dates.').className).toContain(
      'warning',
    );
  });

  it('notes a late date without warning', () => {
    setup({ crops: ['tomato.roma'] });
    choose(dateInput(TOMATO), '2027-05-20');
    const late = note(TOMATO, 'Later than the dates our sources give.');
    expect(late.className).toContain('note');
    expect(late.className).not.toContain('warning');
  });

  it('shows every flag an entry has', () => {
    setup({
      climate: { ...EMPTY_CLIMATE, zone: '2a', frostPattern: 'any-month' },
      crops: ['asparagus'],
    });
    note('Asparagus', "Won't survive a zone 2a winter outdoors.");
    note('Asparagus', 'It can freeze in any month here. Be ready to cover this.');
    note('Asparagus', "Set a planting date to see this crop's schedule.");
  });

  it('says when there is no timing data', () => {
    setup({ crops: ['lemongrass'] });
    note('Lemongrass', 'No timing data for this crop.');
    expect(screen.queryByLabelText('Planting date')).toBeNull();
  });

  it('says to order now for a past order, and dims other past steps', () => {
    vi.setSystemTime(new Date(2027, 2, 10));
    setup({ crops: ['tomato.roma'] });
    const [order, sow, harden] = within(card(TOMATO)).getAllByRole('listitem');
    expect(order.textContent).toBe('Order seedsOrder now3 weeks before sowing');
    expect(order.className).not.toContain('past');
    expect(sow.textContent).toContain('Mar 9');
    expect(sow.className).toContain('past');
    expect(harden.className).not.toContain('past');
  });

  it('ticks off an order, says when it was placed, and takes it back', async () => {
    vi.setSystemTime(new Date(2027, 2, 10));
    const { user } = setup({ crops: ['tomato.roma', 'tomato.roma'] });
    const [first, second] = screen.getAllByRole('article', { name: TOMATO });
    const box = within(first).getByRole<HTMLInputElement>('checkbox', { name: 'Order seeds' });
    const step = () => within(first).getAllByRole('listitem')[0].textContent;
    expect(box.checked).toBe(false);
    await user.click(box);
    expect(box.checked).toBe(true);
    expect(step()).toBe('Order seedsOrdered Mar 10');
    expect(current().entries.map((e) => e.orderedOn)).toEqual(['2027-03-10', undefined]);
    expect(within(second).getAllByRole('listitem')[0].textContent).toContain('Order now');

    await user.click(box);
    expect(step()).toBe('Order seedsOrder now3 weeks before sowing');
    expect(current().entries[0]).not.toHaveProperty('orderedOn');
  });

  it('shows a past order by its date once it is too late to sow', () => {
    // The last day the tomato can be sown indoors is Apr 6.
    vi.setSystemTime(new Date(2027, 3, 7));
    setup({ crops: ['tomato.roma'] });
    const [order] = within(card(TOMATO)).getAllByRole('listitem');
    expect(order.textContent).toBe('Order seedsFeb 163 weeks before sowing');
    expect(order.className).toContain('past');
  });

  it('offers to clear a date where there is no ideal one', async () => {
    const { user } = setup({
      climate: { ...EMPTY_CLIMATE, frostPattern: 'frost-free' },
      crops: ['tomato.roma'],
    });
    choose(dateInput(TOMATO, 'Planting date'), '2027-03-01');
    expect(screen.queryByRole('button', { name: 'Reset to ideal date' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Clear date' }));
    expect(current().entries[0].outdoorDate).toBeUndefined();
  });
});

describe('ideal dates that are the middle of a range', () => {
  const OUTDOOR = 'Our sources give a range. This date is the middle of it.';
  const INDOORS = 'Our sources give a range of weeks indoors. This date uses the middle.';
  const step = (name: string, label: string) => {
    const found = within(card(name))
      .getAllByRole('listitem')
      .find((li) => li.textContent?.startsWith(label));
    if (!found) throw new Error(`no ${label} step`);
    return found;
  };

  // Artichoke is a midpoint both ways, sunflower only outdoors, celeriac only indoors.
  it('says so beside each such step, and nowhere else', () => {
    setup({ crops: ['artichoke', 'sunflower', 'celeriac', 'tomato.roma'] });
    expect(step('Artichoke', 'Transplant outdoors').textContent).toContain(OUTDOOR);
    expect(step('Artichoke', 'Sow indoors').textContent).toContain(INDOORS);
    expect(step('Sunflower', 'Sow outdoors').textContent).toContain(OUTDOOR);
    expect(step('Celeriac', 'Sow indoors').textContent).toContain(INDOORS);
    expect(card('Sunflower').textContent).not.toContain(INDOORS);
    expect(card('Celeriac').textContent).not.toContain(OUTDOOR);
    expect(card(TOMATO).textContent).not.toContain('Our sources give a range');
  });

  it('drops the outdoor note once the date is set by hand, and keeps the indoor one', () => {
    setup({ crops: ['artichoke'] });
    choose(dateInput('Artichoke'), '2027-05-01');
    expect(card('Artichoke').textContent).not.toContain(OUTDOOR);
    expect(step('Artichoke', 'Sow indoors').textContent).toContain(INDOORS);
  });

  it('says nothing on a card with no date', () => {
    setup({ climate: { ...EMPTY_CLIMATE, frostPattern: 'frost-free' }, crops: ['artichoke'] });
    expect(card('Artichoke').textContent).not.toContain('Our sources give a range');
  });
});

describe('dates outside the plan year', () => {
  // Garlic goes in around the first frost, which for a southern 2027 is in 2028.
  const SOUTH: Climate = {
    ...FROSTS,
    hemisphere: 'south',
    lastFrost: '09-20',
    firstFrost: '05-10',
  };

  it('carry their year on the cards, by date, and in calendar details', async () => {
    const { user } = setup({ climate: SOUTH, crops: ['garlic'] });
    const panelText = () => screen.getByRole('tabpanel').textContent;
    expect(rows('Garlic')[0]).toContain('Order clovesApr 26, 2028');
    expect(rows('Garlic')[1]).toMatch(/\([A-Z][a-z]{2} \d+, 2028 to [A-Z][a-z]{2} \d+, 2028\)/);
    await user.click(screen.getByRole('tab', { name: 'By date' }));
    expect(panelText()).toContain('Apr 26, 2028');
    expect(panelText()).toContain('May 17, 2028');
    await user.click(screen.getByRole('tab', { name: 'Calendar' }));
    await user.click(screen.getByRole('button', { name: 'Full season' }));
    await user.click(screen.getAllByTitle('Garlic · Order cloves')[0]);
    expect(screen.getByRole('dialog', { name: 'Schedule details' }).textContent).toContain(
      'Apr 26, 2028',
    );
  });
});

describe('the other tabs', () => {
  it('list every entry by date', async () => {
    const { user } = setup({ crops: ['tomato.roma', 'carrot'] });
    await user.click(screen.getByRole('tab', { name: 'By date' }));
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getAllByText('· Tomato, Roma')).toHaveLength(4);
    expect(within(panel).getAllByText('· Carrot')).toHaveLength(2);
    expect(within(panel).queryByRole('button', { name: 'Flat' })).toBeNull();
  });

  it('show every entry on the calendar, and Escape closes a day before the screen', async () => {
    const { user } = setup({ crops: ['tomato.roma', 'carrot'] });
    await user.click(screen.getByRole('tab', { name: 'Calendar' }));
    await user.click(screen.getByRole('button', { name: 'Full season' }));
    const panel = screen.getByRole('tabpanel');
    // Each bar names its crop.
    expect(within(panel).getAllByTitle('Carrot · Sow outdoors').length).toBeGreaterThan(0);
    await user.click(within(panel).getAllByTitle('Tomato, Roma · Transplant outdoors')[0]);
    const details = screen.getByRole('dialog', { name: 'Schedule details' });
    expect(details.textContent).toContain('May 4 (Apr 20 – May 8)');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Schedule details' })).toBeNull();
    expect(useUiStore.getState().planOpen).toBe(true);
  });
});

describe('the header', () => {
  const header = (name: string | RegExp) => screen.getByLabelText<HTMLInputElement>(name);

  it('lists plans by year, then name, and switches between them', async () => {
    const make = (id: string, name: string, year: number) =>
      store().addPlan(createPlan({ id, name, year }));
    make('a', 'Zed', 2027);
    make('b', 'Alpha', 2028);
    make('c', 'Beta', 2027);
    const user = userEvent.setup();
    render(<Page />);
    const picker = screen.getByRole('combobox', { name: 'Plan' });
    expect(
      within(picker)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Beta', 'Zed', 'Alpha']);
    await user.selectOptions(picker, 'a');
    expect(current().name).toBe('Zed');
  });

  it('calls a plan with a blank name something', () => {
    store().addPlan(createPlan({ id: 'a', name: ' ', year: 2027 }));
    render(<Page />);
    expect(screen.getByRole('option', { name: 'Your plan' })).toBeDefined();
  });

  it('renames a plan, and Escape abandons the rename', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    await user.clear(header('Plan name'));
    await user.type(header('Plan name'), 'Back yard{Enter}');
    expect(current().name).toBe('Back yard');
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    await user.type(header('Plan name'), ' two{Escape}');
    expect(screen.queryByLabelText('Plan name')).toBeNull();
    expect(current().name).toBe('Back yard');
    expect(useUiStore.getState().planOpen).toBe(true);
  });

  it('makes a new plan', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'New plan' }));
    expect(store().plans).toHaveLength(2);
  });

  it('takes only a year that can be saved', async () => {
    const { user } = setup();
    await user.clear(header('Year'));
    expect(current().year).toBe(2027);
    await user.type(header('Year'), '203');
    expect(current().year).toBe(2027);
    await user.type(header('Year'), '0');
    expect(current().year).toBe(2030);
    await user.clear(header('Year'));
    await user.type(header('Year'), '9999');
    expect(current().year).toBe(2030);
    fireEvent.blur(header('Year'));
    expect(header('Year').value).toBe('2030');
  });

  it('takes an order lead from 0 to 26 whole weeks', async () => {
    const { user } = setup({ crops: ['tomato.roma'] });
    const lead = header(/^Order seeds.*weeks ahead/);
    await user.clear(lead);
    expect(current().orderLeadWeeks).toBe(3);
    await user.type(lead, '5');
    expect(current().orderLeadWeeks).toBe(5);
    expect(rows(TOMATO)[0]).toContain('5 weeks before sowing');
    for (const bad of ['27', '-1', '1.5']) {
      choose(lead, bad);
      expect(current().orderLeadWeeks).toBe(5);
    }
  });

  it("copies to a new year, selecting next year's plan with no overrides", async () => {
    const { user } = setup({ crops: ['tomato.roma'] });
    choose(dateInput(TOMATO), '2027-05-07');
    await user.click(screen.getByRole('button', { name: 'Copy to a new year' }));
    expect(store().plans).toHaveLength(2);
    expect(current()).toMatchObject({ year: 2028, name: '2028 plan' });
    expect(current().entries[0].outdoorDate).toBeUndefined();
    expect(dateInput(TOMATO).value).toBe('2028-05-04');
  });

  it('asks before deleting, and Escape closes only the question', async () => {
    const { user } = setup({ crops: ['tomato.roma'] });
    const id = current().id;
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('dialog', { name: 'Delete plan?' })).toBeDefined();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Delete plan?' })).toBeNull();
    expect(useUiStore.getState().planOpen).toBe(true);
    expect(current().id).toBe(id);

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Delete plan' }));
    expect(store().plans.map((p) => p.id)).not.toContain(id);
    // There is always a plan to work on.
    expect(store().plans).toHaveLength(1);
  });

  /** Two plans, with the delete question open for the first. */
  async function askToDelete() {
    const { user } = setup();
    const asked = current().id;
    store().addPlan(createPlan({ id: 'other', name: 'Other', year: 2027 }));
    // The store gives it another id if an earlier test used this one.
    const other = current().id;
    act(() => store().selectPlan(asked));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    return { user, asked, other };
  }

  it('deletes the plan it asked about, though another has become current', async () => {
    const { user, other } = await askToDelete();
    act(() => store().selectPlan(other));
    expect(current().id).toBe(other);
    const question = screen.getByRole('dialog', { name: 'Delete plan?' });
    expect(question.textContent).toContain('“2027 plan”');
    await user.click(screen.getByRole('button', { name: 'Delete plan' }));
    expect(store().plans.map((p) => p.id)).toEqual([other]);
  });

  it('withdraws the question when its plan is gone', async () => {
    const { asked, other } = await askToDelete();
    act(() => store().deletePlan(asked));
    expect(screen.queryByRole('dialog', { name: 'Delete plan?' })).toBeNull();
    expect(store().plans.map((p) => p.id)).toEqual([other]);
  });

  it('drops the open error once another plan is on the screen', async () => {
    const { PlanFormatError } = await import('@eric/planner');
    const { user } = setup();
    const first = current().id;
    files.openPlanFile.mockRejectedValue(new PlanFormatError('Damaged.'));
    await user.click(screen.getByRole('button', { name: 'Open' }));
    await user.click(screen.getByRole('button', { name: 'New plan' }));
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Open' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Plan' }), first);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('downloads the current plan', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Download' }));
    expect(files.downloadPlan).toHaveBeenCalledWith(current());
  });

  it('opens a plan file, and shows why one could not be opened', async () => {
    const { PlanFormatError, parsePlan } = await import('@eric/planner');
    const { user } = setup();
    files.openPlanFile.mockRejectedValueOnce(
      new PlanFormatError('This file is not a plan: it is not valid JSON.'),
    );
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('alert').textContent).toBe(
      'This file is not a plan: it is not valid JSON.',
    );
    files.openPlanFile.mockResolvedValueOnce(
      parsePlan(serializePlan(createPlan({ id: 'f', name: 'From a file', year: 2029 }))),
    );
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(current().name).toBe('From a file');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
