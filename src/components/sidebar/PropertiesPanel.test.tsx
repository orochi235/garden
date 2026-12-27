import { EMPTY_CLIMATE } from '@eric/planner';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTray } from '../../model/nursery';
import { createPlanting, createStructure, createZone } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { PropertiesPanel } from './PropertiesPanel';

beforeEach(() => {
  localStorage.clear();
  useGardenStore.getState().reset();
  useUiStore.getState().reset();
  usePlanStore.setState({ plans: [], currentPlanId: null });
});

it("opens a bed's schedule in a dialog named for the bed", async () => {
  const plan = usePlanStore.getState().createPlan();
  usePlanStore.getState().updatePlan(plan.id, {
    climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' },
  });
  const bed = useGardenStore.getState().garden.structures.find((s) => s.container);
  if (!bed) throw new Error('no bed');
  useGardenStore.getState().addPlanting({ parentId: bed.id, x: 1, y: 1, cultivarId: 'basil' });
  useUiStore.getState().setSelection([bed.id]);

  render(<PropertiesPanel />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Full schedule' }));
  const dialog = screen.getByRole('dialog', { name: `${bed.label} schedule` });
  expect(within(dialog).getAllByText('· Basil').length).toBeGreaterThan(1);
  await user.keyboard('{Escape}');
  expect(dialog.isConnected).toBe(false);
});

it("dates a bed's plants by their own sowing", async () => {
  const plans = usePlanStore.getState();
  const { id: planId, year } = plans.createPlan();
  plans.updatePlan(planId, {
    climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' },
  });
  const basil = { cultivarId: 'basil', cropId: 'basil' };
  plans.addEntries(planId, [basil, basil]);
  const [, second] = usePlanStore.getState().plans[0].entries;
  plans.updateEntry(planId, second.id, { outdoorDate: `${year}-06-15` });
  const { garden } = useGardenStore.getState();
  const bed = garden.structures.find((s) => s.container);
  if (!bed) throw new Error('no bed');
  const plant = createPlanting({
    parentId: bed.id,
    x: 1,
    y: 1,
    cultivarId: 'basil',
    planEntryId: second.id,
  });
  useGardenStore.setState({ garden: { ...garden, plantings: [plant] } });
  useUiStore.getState().setSelection([bed.id]);

  render(<PropertiesPanel />);
  await userEvent.setup().click(screen.getByRole('button', { name: 'Full schedule' }));
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByText('Jun 15').parentElement?.textContent).toContain(
    'Transplant outdoors',
  );
});

describe('what is due', () => {
  const store = () => useGardenStore.getState();
  const select = (...ids: string[]) => act(() => useUiStore.getState().setSelection(ids));
  const crops = () =>
    new Set(screen.queryAllByRole('listitem').map((row) => row.lastChild?.textContent));
  const dates = () => store().garden.plantings.map((p) => p.plantedOn);
  const MARK_ALL = { name: /^Mark \d+ as planted$/ };

  const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
  const zone = createZone({ x: 5, y: 0, width: 4, length: 4 });
  const path = createStructure({ type: 'path', x: 10, y: 0, width: 1, length: 4 });

  /** Two tomatoes and a planted basil in the bed, a carrot in the zone, and a basil in a tray. */
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 0, 1));
    const plans = usePlanStore.getState();
    const { id } = plans.createPlan();
    plans.setYear(id, 2027);
    plans.updatePlan(id, {
      climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' },
    });
    const plant = (parentId: string, x: number, cultivarId: string, plantedOn?: string) =>
      createPlanting({ parentId, x, y: 1, cultivarId, plantedOn });
    const tray = createTray({ rows: 1, cols: 1, cellSize: 'medium', label: 'Tray 1' });
    store().loadGarden({
      ...blankGarden(),
      name: 'Back yard',
      structures: [{ ...bed, label: 'Raised Bed 2' }, path],
      zones: [zone],
      plantings: [
        plant(bed.id, 1, 'tomato'),
        plant(bed.id, 2, 'tomato'),
        plant(bed.id, 3, 'basil', '2026-12-30'),
        plant(zone.id, 1, 'carrot'),
      ],
      nursery: { trays: [tray], seedlings: [] },
    });
    store().sowCell(tray.id, 0, 0, 'basil');
  });
  afterEach(() => vi.useRealTimers());

  it('shows the whole garden when nothing is selected', async () => {
    render(<PropertiesPanel />);
    expect(screen.getByRole('heading', { name: 'Back yard' })).toBeDefined();
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Full schedule' }));
    const dialog = screen.getByRole('dialog', { name: 'Back yard schedule' });
    for (const crop of ['Tomato (2)', 'Basil', 'Carrot']) {
      expect(within(dialog).getAllByText(`· ${crop}`).length).toBeGreaterThan(0);
    }
  });

  it("shows a bed's jobs, and marks all its planned plants planted", async () => {
    render(<PropertiesPanel />);
    select(bed.id);
    expect(screen.getByRole('heading', { name: 'Raised Bed 2' })).toBeDefined();
    expect(crops()).toEqual(new Set(['Tomato (2)']));
    expect(screen.getByRole('button', MARK_ALL).textContent).toBe('Mark 2 as planted');
    await userEvent.setup().click(screen.getByRole('button', MARK_ALL));
    expect(dates()).toEqual(['2027-01-01', '2027-01-01', '2026-12-30', undefined]);
    expect(screen.getByText('Nothing due.')).toBeDefined();
    expect(screen.queryByRole('button', MARK_ALL)).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
    act(() => store().undo());
    expect(dates()).toEqual([undefined, undefined, '2026-12-30', undefined]);
  });

  it('leaves out plants that are hidden when marking all in a bed', async () => {
    const plans = usePlanStore.getState();
    plans.addEntries(plans.plans[0].id, [
      { cultivarId: 'tomato', cropId: 'tomato' },
      { cultivarId: 'peas', cropId: 'peas' },
    ]);
    act(() => store().addPlanting({ parentId: bed.id, x: 1, y: 3, cultivarId: 'peas' }));
    // Peas are in by then, and tomatoes aren't.
    act(() => useUiStore.getState().setGardenDate('2027-04-01'));
    render(<PropertiesPanel />);
    select(bed.id);
    await userEvent.setup().click(screen.getByRole('button', MARK_ALL));
    expect(
      store()
        .garden.plantings.filter((p) => p.plantedOn === '2027-01-01')
        .map((p) => p.cultivarId),
    ).toEqual(['peas']);
    expect(screen.queryByRole('button', MARK_ALL)).toBeNull();
  });

  it('marks only the crop whose turn it is where two take one place', async () => {
    const plans = usePlanStore.getState();
    const { id } = plans.plans[0];
    plans.addEntries(id, [
      { cultivarId: 'peas', cropId: 'peas' },
      { cultivarId: 'tomato', cropId: 'tomato' },
    ]);
    const [peas, tomato] = usePlanStore.getState().plans[0].entries;
    plans.updateEntry(id, peas.id, { outdoorDate: '2027-03-23', outDate: '2027-05-04' });
    plans.updateEntry(id, tomato.id, { outdoorDate: '2027-05-04' });
    act(() =>
      store().loadGarden({
        ...store().garden,
        plantings: ['tomato', 'peas'].map((cultivarId) =>
          createPlanting({ parentId: bed.id, x: 1, y: 1, cultivarId }),
        ),
      }),
    );
    render(<PropertiesPanel />);
    select(bed.id);
    const button = screen.getByRole('button', MARK_ALL);
    expect(button.textContent).toBe('Mark 1 as planted');
    await userEvent.setup().click(button);
    expect(dates()).toEqual([undefined, '2027-01-01']);
    // The tomato waits for the peas to come out.
    expect(screen.queryByRole('button', MARK_ALL)).toBeNull();
  });

  it('says where the plants went when the day shown hides them once planted', async () => {
    const notice = () => useUiStore.getState().notice;
    const plans = usePlanStore.getState();
    const { id } = plans.plans[0];
    plans.addEntries(id, [{ cultivarId: 'tomato', cropId: 'tomato' }]);
    const [entry] = usePlanStore.getState().plans[0].entries;
    plans.updateEntry(id, entry.id, { outdoorDate: '2027-05-04' });
    vi.setSystemTime(new Date(2027, 5, 20));
    act(() => useUiStore.getState().setGardenDate('2027-05-10'));
    render(<PropertiesPanel />);
    select(bed.id);
    await userEvent.setup().click(screen.getByRole('button', MARK_ALL));
    const [a, b] = store().garden.plantings;
    expect(notice()).toMatchObject({
      text: "2 planted. They aren't shown on May 10.",
      plantIds: [a.id, b.id],
    });
    // Nothing is said of plants still in sight.
    act(() => store().undo());
    act(() => useUiStore.getState().setGardenDate(null));
    await userEvent.setup().click(screen.getByRole('button', MARK_ALL));
    expect(notice()).toBeNull();
  });

  it('does not mark a locked layer, and says why', () => {
    render(<PropertiesPanel />);
    select(bed.id);
    act(() => useUiStore.getState().setLayerLocked('plantings', true));
    expect((screen.getByRole('button', MARK_ALL) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('The plants layer is locked.')).toBeDefined();
  });

  it("shows a zone's jobs, and none for something that holds no plants", () => {
    render(<PropertiesPanel />);
    select(zone.id);
    expect(crops()).toEqual(new Set(['Carrot']));
    select(path.id);
    expect(screen.queryByRole('region', { name: 'Next' })).toBeNull();
  });

  it("shows one plant's plan and jobs above its properties", () => {
    render(<PropertiesPanel />);
    select(store().garden.plantings[0].id);
    expect(screen.getByRole('heading', { name: 'Tomato' })).toBeDefined();
    expect(screen.getByText('Not in your plan')).toBeDefined();
    expect(crops()).toEqual(new Set(['Tomato']));
    expect(screen.getByLabelText('Label')).toBeDefined();
  });

  it('applies one sowing to several plants of a cultivar', async () => {
    const plans = usePlanStore.getState();
    const { id } = plans.plans[0];
    const tomato = { cultivarId: 'tomato', cropId: 'tomato' };
    plans.addEntries(id, [tomato, tomato]);
    const [, late] = usePlanStore.getState().plans[0].entries;
    plans.updateEntry(id, late.id, { outdoorDate: '2027-06-15' });
    render(<PropertiesPanel />);
    const [a, b] = store().garden.plantings;
    select(a.id, b.id);
    await userEvent.setup().selectOptions(screen.getByLabelText('Planned as'), late.id);
    expect(store().garden.plantings.map((p) => p.planEntryId)).toEqual([
      late.id,
      late.id,
      undefined,
      undefined,
    ]);
    act(() => store().undo());
    expect(store().garden.plantings[0]).not.toHaveProperty('planEntryId');
  });

  it('shows jobs and the planted control for plants of different cultivars', async () => {
    render(<PropertiesPanel />);
    const [tomato, , , carrot] = store().garden.plantings;
    select(tomato.id, carrot.id);
    expect(screen.queryByRole('region', { name: 'Plan' })).toBeNull();
    expect(crops()).toEqual(new Set(['Tomato', 'Carrot']));
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mark as planted' }));
    expect(dates()).toEqual(['2027-01-01', undefined, '2026-12-30', '2027-01-01']);
  });

  it('covers the plants in every bed selected, each once', () => {
    render(<PropertiesPanel />);
    select(bed.id, zone.id, store().garden.plantings[0].id);
    expect(crops()).toEqual(new Set(['Tomato (2)', 'Carrot']));
  });
});

describe('editing fields', () => {
  const store = () => useGardenStore.getState();
  const bed = createStructure({
    type: 'raised-bed',
    label: 'Bed',
    x: 1,
    y: 1,
    width: 4,
    length: 8,
  });
  const saved = () => store().garden.structures[0];
  const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;

  beforeEach(() => {
    store().loadGarden({ ...blankGarden(), structures: [bed] });
    useUiStore.getState().setSelection([bed.id]);
    render(<PropertiesPanel />);
  });

  it('makes one undo step of a name, however long, and saves it as it is typed', async () => {
    const user = userEvent.setup();
    await user.type(field('Label'), ' by the fence');
    expect(saved().label).toBe('Bed by the fence');
    act(() => store().undo());
    expect(saved().label).toBe('Bed');
    expect(store().canUndo()).toBe(false);
  });

  it('makes one undo step of each field', async () => {
    const user = userEvent.setup();
    await user.type(field('Label'), ' two');
    await user.clear(field('Width'));
    await user.type(field('Width'), '12');
    expect(saved()).toMatchObject({ label: 'Bed two', width: 12 });
    act(() => store().undo());
    expect(saved()).toMatchObject({ label: 'Bed two', width: 4 });
  });

  it('makes a second undo step of an edit after Enter', async () => {
    const user = userEvent.setup();
    await user.type(field('Label'), ' two{Enter} three');
    act(() => store().undo());
    expect(saved().label).toBe('Bed two');
  });

  it.each(['', '0', '-3'])('keeps the size when the width is "%s"', async (text) => {
    const user = userEvent.setup();
    await user.clear(field('Width'));
    if (text) await user.type(field('Width'), text);
    expect(field('Width').value).toBe(text);
    expect(saved().width).toBe(4);
    await user.tab();
    expect(field('Width').value).toBe('4');
    expect(store().canUndo()).toBe(false);
  });

  it('shows what undo brought back while the field still has the focus', async () => {
    const user = userEvent.setup();
    await user.clear(field('Width'));
    await user.type(field('Width'), '12');
    act(() => store().undo());
    expect(field('Width').value).toBe('4');
  });

  it('starts afresh in the same field of another bed', async () => {
    const other = createStructure({ type: 'pot', label: 'Pot', x: 9, y: 1, width: 1, length: 1 });
    act(() => store().loadGarden({ ...blankGarden(), structures: [bed, other] }));
    const user = userEvent.setup();
    await user.type(field('Label'), '!');
    act(() => useUiStore.getState().setSelection([other.id]));
    await user.type(field('Label'), '?');
    act(() => store().undo());
    expect(store().garden.structures.map((s) => s.label)).toEqual(['Bed!', 'Pot']);
  });
});
