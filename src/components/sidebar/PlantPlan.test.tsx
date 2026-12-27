import { type Climate, EMPTY_CLIMATE, type PlanEntry } from '@eric/planner';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeedling, createTray } from '../../model/nursery';
import { plantRefs } from '../../model/planLinks';
import { createPlanting, createStructure, type Planting } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { withKnownEndings } from '../../testing/knownEndings';
import { todayIso } from '../schedule/calendar/calendarLayout';
import { PlantPlan, SelectedPlants } from './PlantPlan';

withKnownEndings();

const FROSTS: Climate = { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' };
const TOMATO: PlanEntry = { id: 't1', cultivarId: 'tomato', cropId: 'tomato' };
const LATE: PlanEntry = { ...TOMATO, id: 't2', outdoorDate: '2027-06-15' };
const BASIL: PlanEntry = { id: 'b', cultivarId: 'basil', cropId: 'basil' };

const garden = () => useGardenStore.getState().garden;
const entries = () => usePlanStore.getState().plans[0].entries;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 4, 6));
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

/** Tomatoes in a bed, one for each set of fields, and one tomato seedling. */
function setGarden(...tomatoes: Partial<Planting>[]) {
  const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
  const tray = createTray({ rows: 1, cols: 1, cellSize: 'medium', label: 'Tray' });
  useGardenStore.getState().loadGarden({
    ...blankGarden(),
    structures: [bed],
    plantings: tomatoes.map((fields, i) => ({
      ...createPlanting({ parentId: bed.id, x: i, y: 1, cultivarId: 'tomato' }),
      ...fields,
    })),
    nursery: {
      trays: [tray],
      seedlings: [createSeedling({ cultivarId: 'tomato', trayId: tray.id, row: 0, col: 0 })],
    },
  });
}

/** The panel for some of the plants, by position, as the garden has them now. */
function Panel({ which }: { which: number[] }) {
  const refs = plantRefs(
    useGardenStore((s) => s.garden),
    todayIso(),
  );
  return <PlantPlan plants={which.map((i) => refs[i])} />;
}
function show(...which: number[]) {
  render(<Panel which={which} />);
  return userEvent.setup();
}

const menu = () => screen.getByLabelText<HTMLSelectElement>('Planned as');
const button = (name: string) => screen.getByRole('button', { name });
const missing = (name: string) => expect(screen.queryByRole('button', { name })).toBeNull();

describe('which sowing', () => {
  it('moves a plant to another sowing of its cultivar', async () => {
    setPlan([TOMATO, BASIL, LATE]);
    setGarden({ planEntryId: 't1' }, {});
    const user = show(0);
    expect([...menu().options].map((o) => o.text)).toEqual([
      'Transplant outdoors May 4',
      'Transplant outdoors Jun 15',
    ]);
    expect(menu().value).toBe('t1');
    await user.selectOptions(menu(), 't2');
    expect(garden().plantings.map((p) => p.planEntryId)).toEqual(['t2', undefined]);
    expect(menu().value).toBe('t2');
    expect(screen.getByLabelText<HTMLInputElement>('Transplant outdoors date').value).toBe(
      '2027-06-15',
    );
    act(() => useGardenStore.getState().undo());
    expect(menu().value).toBe('t1');
  });

  it('applies one sowing to all the plants, whichever each had', async () => {
    setPlan([TOMATO, LATE]);
    setGarden({ planEntryId: 't1' }, { planEntryId: 't2' }, {});
    const user = show(0, 1);
    expect(menu().selectedOptions[0].text).toBe('Several sowings');
    // Which sowing's date it would be isn't clear.
    expect(screen.queryByLabelText('Transplant outdoors date')).toBeNull();
    await user.selectOptions(menu(), 't2');
    expect(garden().plantings.map((p) => p.planEntryId)).toEqual(['t2', 't2', undefined]);
    expect(screen.getByLabelText('Transplant outdoors date')).toBeDefined();
  });

  it('has no menu for the only sowing', () => {
    setPlan([TOMATO, BASIL]);
    setGarden({});
    show(0);
    expect(screen.queryByRole('combobox', { name: 'Planned as' })).toBeNull();
    expect(screen.getByLabelText('Transplant outdoors date')).toBeDefined();
  });

  it('changes the date for the whole sowing, and says so', () => {
    setPlan([TOMATO, LATE]);
    setGarden({ planEntryId: 't1' }, { planEntryId: 't2' }, { planEntryId: 't2' });
    // The seedling falls back to the first sowing.
    const { rerender } = render(<Panel which={[0]} />);
    expect(screen.getByText('Changes the whole sowing')).toBeDefined();
    const date = screen.getByLabelText('Transplant outdoors date');
    fireEvent.change(date, { target: { value: '2027-05-10' } });
    expect(entries().map((e) => e.outdoorDate)).toEqual(['2027-05-10', '2027-06-15']);

    // With every plant of a sowing selected, there are no others to change.
    rerender(<Panel which={[1, 2]} />);
    expect(screen.queryByText('Changes the whole sowing')).toBeNull();
  });

  it('leaves the date alone while one is half typed', () => {
    setPlan([LATE]);
    setGarden({});
    show(0);
    const date = screen.getByLabelText('Transplant outdoors date');
    fireEvent.change(date, { target: { value: '0202-05-10' } });
    expect(entries()[0].outdoorDate).toBe('2027-06-15');
  });

  it('changes the method for the whole sowing', async () => {
    setPlan([BASIL]);
    setGarden({ cultivarId: 'basil' });
    const user = show(0);
    await user.selectOptions(screen.getByLabelText('Method'), 'Sow outdoors');
    expect(entries()[0].method).toBe('direct');
    expect(screen.getByLabelText('Sow outdoors date')).toBeDefined();
  });

  it('keeps a seedling with no link in its sowing when the method changes', async () => {
    setPlan([BASIL, { ...BASIL, id: 'b2', outdoorDate: '2027-06-15' }]);
    setGarden();
    const { nursery } = garden();
    const seedlings = nursery.seedlings.map((s) => ({ ...s, cultivarId: 'basil' }));
    useGardenStore.getState().loadGarden({ ...garden(), nursery: { ...nursery, seedlings } });
    const user = show(0);
    expect(menu().value).toBe('b');
    await user.selectOptions(screen.getByLabelText('Method'), 'Sow outdoors');
    expect(entries().map((e) => e.method)).toEqual(['direct', undefined]);
    expect(menu().value).toBe('b');
    expect(garden().nursery.seedlings[0].planEntryId).toBe('b');
  });

  it('warns about the date, as the card does', () => {
    setPlan([{ ...TOMATO, outdoorDate: '2027-03-01' }]);
    setGarden({});
    show(0);
    expect(screen.getByText('Outside the usual window for your frost dates.')).toBeDefined();
  });
});

describe('a plant in no entry', () => {
  it('adds an unplanned plant to the plan and links it', async () => {
    setPlan([BASIL]);
    setGarden({}, {});
    const user = show(0);
    expect(screen.getByText('Not in your plan')).toBeDefined();
    await user.click(button('Add to plan'));
    expect(entries()).toMatchObject([{ id: 'b' }, { cultivarId: 'tomato', cropId: 'tomato' }]);
    expect(garden().plantings.map((p) => p.planEntryId)).toEqual([entries()[1].id, undefined]);
    expect(screen.queryByText('Not in your plan')).toBeNull();
    // The button is gone, so the focus stays nearby rather than nowhere.
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Plan' }));
  });

  it("can't add a cultivar the garden doesn't know", () => {
    setPlan([BASIL]);
    setGarden({ cultivarId: 'gone.away' });
    show(0);
    expect(screen.getByText('Not in your plan')).toBeDefined();
    missing('Add to plan');
  });

  it('says nothing of a plan while there is none', () => {
    setGarden({});
    show(0);
    expect(screen.queryByText('Not in your plan')).toBeNull();
    expect(button('Mark as planted')).toBeDefined();
  });
});

describe('planted', () => {
  const dates = () => garden().plantings.map((p) => p.plantedOn);
  const date = () => screen.getByLabelText<HTMLInputElement>('Planted date');
  const undo = () => act(() => useGardenStore.getState().undo());
  /** As a browser does: each key that leaves a whole date in the field sends both events. */
  function type(...values: string[]) {
    act(() => date().focus());
    for (const value of values) {
      fireEvent.keyDown(date(), { key: '1' });
      pass(value);
      fireEvent.change(date());
    }
  }
  /** A date the open calendar passes over. The field gets no keys while it is open. */
  const pass = (value: string) => fireEvent.input(date(), { target: { value } });

  it('marks a plant planted, edits the date, and takes it back', async () => {
    setPlan([TOMATO]);
    setGarden({}, {});
    const user = show(0);
    await user.click(button('Mark as planted'));
    expect(dates()).toEqual(['2027-05-06', undefined]);
    // The button that takes it back is where the first one was, and has the focus.
    expect(document.activeElement).toBe(button('Mark as not planted'));

    expect(date().value).toBe('2027-05-06');
    type('2027-05-01');
    await user.keyboard('{Enter}');
    expect(dates()).toEqual(['2027-05-01', undefined]);
    // Emptying the date isn't how to take it back.
    type('');
    await user.tab();
    expect(dates()).toEqual(['2027-05-01', undefined]);
    expect(date().value).toBe('2027-05-01');

    await user.click(button('Mark as not planted'));
    expect(garden().plantings[0]).not.toHaveProperty('plantedOn');
    expect(screen.queryByLabelText('Planted date')).toBeNull();
  });

  describe('typing a date', () => {
    beforeEach(() => setGarden({ plantedOn: '2027-05-04' }, { plantedOn: '2027-04-01' }));
    const TWELFTH = ['2027-05-01', '2027-05-12'];

    it.each([
      ['Enter', () => userEvent.keyboard('{Enter}')],
      ['Escape', () => userEvent.keyboard('{Escape}')],
      ['leaving the field', () => userEvent.tab()],
      ['a click elsewhere', () => userEvent.click(document.body)],
    ])('saves the last date once, on %s', async (_, finish) => {
      show(0);
      type(...TWELFTH);
      expect(dates()[0]).toBe('2027-05-04');
      await finish();
      expect(dates()[0]).toBe('2027-05-12');
      undo();
      expect(dates()[0]).toBe('2027-05-04');
      expect(date().value).toBe('2027-05-04');
      expect(useGardenStore.getState().canUndo()).toBe(false);
    });

    it('saves it to the plant it was typed for when another is selected', () => {
      const { rerender } = render(<Panel which={[0]} />);
      type(...TWELFTH);
      rerender(<Panel which={[1]} />);
      expect(dates()).toEqual(['2027-05-12', '2027-04-01']);
      expect(date().value).toBe('2027-04-01');
      undo();
      expect(dates()).toEqual(['2027-05-04', '2027-04-01']);
    });

    it('saves it when the panel goes', () => {
      const { unmount } = render(<Panel which={[0]} />);
      type(...TWELFTH);
      unmount();
      expect(dates()[0]).toBe('2027-05-12');
    });

    it('saves it before a shortcut, so that undo takes back the typing', () => {
      show(0);
      type(...TWELFTH);
      fireEvent.keyDown(date(), { key: 'Meta', metaKey: true });
      expect(dates()[0]).toBe('2027-05-12');
      undo();
      expect(date().value).toBe('2027-05-04');
    });

    it('records nothing when the date ends up the same', async () => {
      show(0);
      type('2027-05-01', '2027-05-04');
      await userEvent.tab();
      expect(useGardenStore.getState().canUndo()).toBe(false);
    });

    it('forgets a date that the field no longer holds', async () => {
      show(0);
      // 1 and then Backspace, in the day.
      type('2027-05-01');
      Object.defineProperty(date(), 'validity', {
        value: { badInput: true },
        configurable: true,
      });
      pass('');
      await userEvent.tab();
      expect(dates()[0]).toBe('2027-05-04');
      expect(useGardenStore.getState().canUndo()).toBe(false);
    });

    it('forgets it once the year is being typed over, too', async () => {
      show(0);
      type('2027-05-01');
      pass('0002-05-01');
      await userEvent.tab();
      expect(dates()[0]).toBe('2027-05-04');
    });

    it('saves a date picked from the calendar at once, but not those passed over', () => {
      show(0);
      type('2027-05-01');
      fireEvent.pointerDown(date());
      pass('2027-05-02');
      pass('2027-05-09');
      expect(dates()[0]).toBe('2027-05-04');
      fireEvent.change(date());
      expect(dates()[0]).toBe('2027-05-09');
      undo();
      expect(dates()[0]).toBe('2027-05-04');
    });

    it.each([
      ['Space', { key: ' ' }],
      ['Enter', { key: 'Enter' }],
      ['F4', { key: 'F4' }],
      ['Alt+Down', { key: 'ArrowDown', altKey: true }],
    ])('saves a date picked at once from a calendar opened with %s', (_, key) => {
      show(0);
      act(() => date().focus());
      fireEvent.keyDown(date(), { key: 'Tab' });
      fireEvent.keyDown(date(), key);
      pass('2027-05-09');
      expect(dates()[0]).toBe('2027-05-04');
      fireEvent.change(date());
      expect(dates()[0]).toBe('2027-05-09');
    });

    it('waits for the end of a date changed with the arrows', () => {
      show(0);
      act(() => date().focus());
      fireEvent.keyDown(date(), { key: 'ArrowDown' });
      pass('2027-05-03');
      fireEvent.change(date());
      expect(dates()[0]).toBe('2027-05-04');
    });
  });

  it('has both controls when only some are planted, each for its own', async () => {
    setGarden({ plantedOn: '2027-05-01' }, { plantedOn: '2027-05-02' }, {});
    const user = show(0, 1, 2);
    expect(screen.getByText('2 of 3 planted')).toBeDefined();
    // Two dates can't be shown as one.
    expect(date().value).toBe('');
    await user.click(button('Mark as planted'));
    expect(dates()).toEqual(['2027-05-01', '2027-05-02', '2027-05-06']);
    missing('Mark as planted');
    await user.click(button('Mark as not planted'));
    expect(dates()).toEqual([undefined, undefined, undefined]);
  });

  it('has no planted control for a seedling', () => {
    setPlan([TOMATO]);
    setGarden({});
    show(1);
    expect(screen.getByLabelText('Transplant outdoors date')).toBeDefined();
    expect(screen.queryByRole('button', { name: /planted/ })).toBeNull();
    expect(screen.queryByLabelText('Planted date')).toBeNull();
  });

  it('marks a seedling as hardening off, edits the date, and takes it back', async () => {
    setPlan([TOMATO]);
    setGarden({});
    act(() => useUiStore.getState().setLayerLocked('plantings', true));
    const user = show(1);
    const since = () => garden().nursery.seedlings[0].hardeningSince;
    // Seedlings aren't in the locked layer.
    await user.click(button('Mark as hardening off'));
    expect(since()).toBe('2027-05-06');
    expect(document.activeElement).toBe(button('Mark as not hardening off'));
    const field = screen.getByLabelText<HTMLInputElement>('Hardening off since');
    expect(field.value).toBe('2027-05-06');
    fireEvent.pointerDown(field);
    fireEvent.input(field, { target: { value: '2027-05-01' } });
    fireEvent.change(field);
    expect(since()).toBe('2027-05-01');
    await user.click(button('Mark as not hardening off'));
    expect(garden().nursery.seedlings[0]).not.toHaveProperty('hardeningSince');
    expect(screen.queryByLabelText('Hardening off since')).toBeNull();
  });

  it('is disabled, with the sowing, while the plants layer is locked, and says why', () => {
    setPlan([TOMATO, LATE]);
    setGarden({});
    act(() => useUiStore.getState().setLayerLocked('plantings', true));
    show(0);
    expect((button('Mark as planted') as HTMLButtonElement).disabled).toBe(true);
    expect(menu().disabled).toBe(true);
    expect(screen.getByText('The plants layer is locked.')).toBeDefined();
  });
});

describe('out of the ground', () => {
  const PEAS: PlanEntry = { id: 'p1', cultivarId: 'peas', cropId: 'peas' };
  const KALE: PlanEntry = { id: 'k', cultivarId: 'kale', cropId: 'kale' };
  const planned = () => screen.getByLabelText<HTMLInputElement>('Out of the ground date');
  const own = () => screen.getByLabelText<HTMLInputElement>('Day these come out of the ground');
  const outs = () => garden().plantings.map((p) => p.outOn);
  const undo = () => act(() => useGardenStore.getState().undo());

  it("shows a planned plant's estimate, and changes it for the sowing", async () => {
    setPlan([PEAS]);
    setGarden({ cultivarId: 'peas' });
    const user = show(0);
    expect(planned().value).toBe('2027-06-08');
    expect(screen.getByText('Out of the ground about')).toBeDefined();
    expect(screen.getByText('11 weeks after sowing')).toBeDefined();
    missing('Reset to estimate');
    fireEvent.change(planned(), { target: { value: '2027-06-01' } });
    expect(entries()[0].outDate).toBe('2027-06-01');
    expect(screen.queryByText('Out of the ground about')).toBeNull();
    await user.click(button('Reset to estimate'));
    expect(entries()[0]).not.toHaveProperty('outDate');
    expect(planned().value).toBe('2027-06-08');
  });

  it('says when a date is too early to be used', () => {
    setPlan([{ ...PEAS, outDate: '2027-03-01' }]);
    setGarden({ cultivarId: 'peas' });
    show(0);
    expect(planned().value).toBe('2027-06-08');
    expect(screen.getByText(/isn’t used/)).toBeDefined();
    expect(button('Reset to estimate')).toBeDefined();
  });

  it('has no date for a crop that stays, and clears one set by hand', async () => {
    setPlan([KALE]);
    setGarden({ cultivarId: 'kale' });
    const user = show(0);
    expect(planned().value).toBe('');
    expect(screen.getByText('Stays until you say')).toBeDefined();
    fireEvent.change(planned(), { target: { value: '2027-11-01' } });
    await user.click(button('Clear date'));
    expect(planned().value).toBe('');
  });

  it('marks planted plants finished, says so, and takes it back', async () => {
    setPlan([PEAS]);
    setGarden(
      { cultivarId: 'peas', plantedOn: '2027-04-01' },
      { cultivarId: 'peas', plantedOn: '2027-04-01' },
    );
    const user = show(0, 1);
    // The entry's date is no longer theirs.
    expect(screen.queryByLabelText('Out of the ground date')).toBeNull();
    expect(own().value).toBe('2027-06-17');
    await user.click(button('Mark as finished'));
    expect(outs()).toEqual(['2027-05-06', '2027-05-06']);
    expect(useUiStore.getState().notice).toMatchObject({
      text: '2 finished: Peas',
      plantIds: garden().plantings.map((p) => p.id),
    });
    expect(document.activeElement).toBe(button('Mark as not finished'));
    missing('Reset to estimate');
    await user.click(button('Mark as not finished'));
    expect(outs()).toEqual([undefined, undefined]);
    undo();
    undo();
    expect(outs()).toEqual([undefined, undefined]);
    expect(useGardenStore.getState().canUndo()).toBe(false);
  });

  it('names no crop when several are marked finished at once', async () => {
    setGarden({ cultivarId: 'peas', plantedOn: '2027-04-01' }, { plantedOn: '2027-04-01' });
    const refs = plantRefs(garden(), todayIso()).slice(0, 2);
    render(<SelectedPlants plants={refs} />);
    await userEvent.click(button('Mark as finished'));
    expect(useUiStore.getState().notice?.text).toBe('2 finished');
  });

  it('counts only plants that are in the ground, and waits for the day of the others', async () => {
    const IN = { cultivarId: 'peas', plantedOn: '2027-01-01' };
    const AHEAD = { cultivarId: 'peas', plantedOn: '2099-05-20' };
    setGarden(IN, AHEAD);
    const refs = () => plantRefs(garden(), todayIso());
    const { unmount } = render(<SelectedPlants plants={refs().slice(0, 2)} />);
    await userEvent.click(button('Mark as finished'));
    expect(useUiStore.getState().notice?.text).toBe('1 finished: Peas');
    unmount();
    render(<SelectedPlants plants={refs().slice(1, 2)} />);
    expect(button('Mark as finished')).toHaveProperty('disabled', true);
  });

  it('takes a day ahead, and goes back to the estimate', async () => {
    setPlan([PEAS]);
    setGarden({ cultivarId: 'peas', plantedOn: '2027-04-01' });
    const user = show(0);
    fireEvent.pointerDown(own());
    fireEvent.input(own(), { target: { value: '2027-07-01' } });
    fireEvent.change(own());
    expect(outs()).toEqual(['2027-07-01']);
    // It is still growing.
    expect(button('Mark as finished')).toBeDefined();
    await user.click(button('Reset to estimate'));
    expect(outs()).toEqual([undefined]);
    expect(own().value).toBe('2027-06-17');
  });

  it('leaves the date alone where it is before the planting', () => {
    setGarden({ plantedOn: '2027-04-01', outOn: '2027-05-01' });
    show(0);
    fireEvent.pointerDown(own());
    fireEvent.input(own(), { target: { value: '2027-03-01' } });
    fireEvent.change(own());
    expect(outs()).toEqual(['2027-05-01']);
  });

  it('has both controls when only some are finished, each for its own', async () => {
    setGarden({ plantedOn: '2027-04-01', outOn: '2027-05-01' }, { plantedOn: '2027-04-01' });
    const user = show(0, 1);
    expect(screen.getByText('1 of 2 finished')).toBeDefined();
    await user.click(button('Mark as not finished'));
    expect(outs()).toEqual([undefined, undefined]);
    undo();
    await user.click(button('Mark as finished'));
    expect(outs()).toEqual(['2027-05-01', '2027-05-06']);
  });

  it('is disabled while the plants layer is locked', () => {
    setGarden({ plantedOn: '2027-04-01' });
    useUiStore.getState().setLayerLocked('plantings', true);
    show(0);
    expect(button('Mark as finished')).toHaveProperty('disabled', true);
    expect(own().disabled).toBe(true);
  });
});
