import { EMPTY_CLIMATE } from '@eric/planner';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTray } from '../../model/nursery';
import { useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { NurseryPanel } from './NurseryPanel';

const store = () => useGardenStore.getState();
const seedlings = () => store().garden.nursery.seedlings;
const select = (...ids: string[]) => act(() => useUiStore.getState().setSelection(ids));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 1));
  localStorage.clear();
  store().reset();
  useUiStore.getState().reset();
  usePlanStore.setState({ plans: [], currentPlanId: null });
  usePlanStore.getState().addPlan({
    id: 'p',
    version: 1,
    name: '2027 plan',
    year: 2027,
    orderLeadWeeks: 3,
    climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' },
    entries: [
      { id: 't1', cultivarId: 'tomato', cropId: 'tomato' },
      { id: 't2', cultivarId: 'tomato', cropId: 'tomato', outdoorDate: '2027-06-15' },
    ],
  });
  const [a, b] = ['Tray 1', 'Tray 2'].map((label) =>
    createTray({ rows: 1, cols: 3, cellSize: 'medium', label }),
  );
  for (const tray of [a, b]) store().addTray(tray);
  store().sowCell(a.id, 0, 0, 'tomato');
  store().sowCell(a.id, 0, 1, 'tomato');
  store().sowCell(a.id, 0, 2, 'basil');
  store().sowCell(b.id, 0, 0, 'basil');
  useUiStore.getState().setAppMode('nursery');
  useUiStore.getState().setCurrentTrayId(a.id);
});
afterEach(() => vi.useRealTimers());

const crops = () => screen.queryAllByRole('listitem').map((row) => row.lastChild?.textContent);

it('shows the current tray when nothing is selected in the tray view', () => {
  render(<NurseryPanel />);
  expect(screen.getByRole('heading', { name: 'Tray 1' })).toBeDefined();
  // Already sown, so hardening off comes first.
  expect(screen.getAllByText('Harden off')).toHaveLength(2);
  expect(new Set(crops())).toEqual(new Set(['Tomato (2)', 'Basil']));

  act(() => useUiStore.getState().setCurrentTrayId(store().garden.nursery.trays[1].id));
  expect(screen.getByRole('heading', { name: 'Tray 2' })).toBeDefined();
  expect(new Set(crops())).toEqual(new Set(['Basil']));
});

it("shows a seedling's plan and jobs, and links it in the tray view's undo", async () => {
  render(<NurseryPanel />);
  select(seedlings()[0].id);
  expect(screen.getByRole('heading', { name: 'Tomato' })).toBeDefined();
  expect(crops()).toEqual(['Tomato', 'Tomato']);
  await userEvent.setup().selectOptions(screen.getByLabelText('Planned as'), 't2');
  expect(seedlings()[0].planEntryId).toBe('t2');
  act(() => store().undo());
  expect(seedlings()[0]).not.toHaveProperty('planEntryId');
});

it('applies one sowing to several seedlings of a cultivar', async () => {
  render(<NurseryPanel />);
  select(seedlings()[0].id, seedlings()[1].id);
  expect(screen.getByRole('heading', { name: 'Tomato (2)' })).toBeDefined();
  await userEvent.setup().selectOptions(screen.getByLabelText('Planned as'), 't2');
  expect(seedlings().map((s) => s.planEntryId)).toEqual(['t2', 't2', undefined, undefined]);
});

it('shows only the jobs of seedlings of different cultivars', () => {
  render(<NurseryPanel />);
  select(seedlings()[0].id, seedlings()[2].id);
  expect(screen.getByRole('heading', { name: '2 seedlings' })).toBeDefined();
  expect(screen.queryByRole('region', { name: 'Plan' })).toBeNull();
  expect(new Set(crops())).toEqual(new Set(['Tomato', 'Basil']));
});

it("leaves another tray's seedlings when the current tray changes", () => {
  render(<NurseryPanel />);
  select(seedlings()[0].id);
  act(() => useUiStore.getState().setCurrentTrayId(store().garden.nursery.trays[1].id));
  expect(screen.getByRole('heading', { name: 'Tray 2' })).toBeDefined();
});

it('stays on a selected seedling dragged to another tray, which is not made current', () => {
  render(<NurseryPanel />);
  const { id } = seedlings()[0];
  const [from, to] = store().garden.nursery.trays;
  select(id);
  act(() =>
    store().moveSeedlingsAcrossTrays([
      { seedlingId: id, fromTrayId: from.id, toTrayId: to.id, toRow: 0, toCol: 1 },
    ]),
  );
  expect(seedlings().find((s) => s.id === id)?.trayId).toBe(to.id);
  expect(screen.getByRole('heading', { name: 'Tomato' })).toBeDefined();
});

it('has nothing to say without a tray', () => {
  act(() => useUiStore.getState().setCurrentTrayId(null));
  render(<NurseryPanel />);
  expect(screen.getByText('No tray')).toBeDefined();
});
