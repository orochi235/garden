import { createPlan, EMPTY_CLIMATE } from '@eric/planner';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAllCultivars } from '../../model/cultivars';
import { createSeedling, createTray } from '../../model/nursery';
import { createPlanting, createStructure } from '../../model/types';
import { useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { PlantsListView } from './PlantsListView';
import { PlantsModal } from './PlantsModal';

function seedGarden() {
  useGardenStore.getState().reset();
  useUiStore.getState().reset();
  const garden = useGardenStore.getState().garden;
  const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
  bed.label = 'Bed A';
  const cv = getAllCultivars()[0];
  const planting = createPlanting({ parentId: bed.id, x: 1, y: 1, cultivarId: cv.id });
  useGardenStore.setState({
    garden: { ...garden, structures: [bed], plantings: [planting] },
  });
  return { bed, planting, cv };
}

describe('PlantsListView', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders a row for each planting with the default columns', () => {
    const { cv } = seedGarden();
    render(<PlantsListView />);
    expect(screen.getByRole('columnheader', { name: /name/i })).toBeDefined();
    expect(screen.getByRole('columnheader', { name: /location/i })).toBeDefined();
    expect(screen.getByRole('columnheader', { name: /stage/i })).toBeDefined();
    const row = screen.getByRole('row', { name: new RegExp(cv.name, 'i') });
    expect(within(row).getByText('Bed A')).toBeDefined();
    expect(within(row).getByText('Planned')).toBeDefined();
  });

  it('renders every row of a large garden, though it opens on the first of them', () => {
    const { bed, cv } = seedGarden();
    const { garden } = useGardenStore.getState();
    const plantings = Array.from({ length: 150 }, () =>
      createPlanting({ parentId: bed.id, x: 1, y: 1, cultivarId: cv.id }),
    );
    useGardenStore.setState({ garden: { ...garden, plantings } });
    render(<PlantsListView />);
    expect(screen.getAllByRole('row', { name: cv.name })).toHaveLength(150);
  });

  it('renders empty state when the garden has no plants', () => {
    useGardenStore.getState().reset();
    useUiStore.getState().reset();
    render(<PlantsListView />);
    expect(screen.getByText(/no plants in this garden/i)).toBeDefined();
  });

  it('sorts rows by Location when its header is clicked, toggling direction', async () => {
    useGardenStore.getState().reset();
    useUiStore.getState().reset();
    const garden = useGardenStore.getState().garden;
    const aBed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    aBed.label = 'Aaa Bed';
    const zBed = createStructure({ type: 'raised-bed', x: 5, y: 5, width: 4, length: 4 });
    zBed.label = 'Zzz Bed';
    const cv = getAllCultivars()[0];
    // Insert Zzz first so insertion order does NOT match asc sort.
    const pZ = createPlanting({ parentId: zBed.id, x: 0, y: 0, cultivarId: cv.id });
    const pA = createPlanting({ parentId: aBed.id, x: 0, y: 0, cultivarId: cv.id });
    useGardenStore.setState({
      garden: { ...garden, structures: [aBed, zBed], plantings: [pZ, pA] },
    });
    const user = userEvent.setup();
    render(<PlantsListView />);

    const locations = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((tr) => {
          const cells = within(tr).getAllByRole('cell');
          // Locate the Location cell by index: Icon(0) Name(1) Variety(2) Category(3) Location(4) …
          return cells[4].textContent;
        });

    // Insertion order initially: Zzz Bed, Aaa Bed (no sort applied yet — default sort is by name, ties)
    // After first click on Location: asc — Aaa Bed first.
    await user.click(screen.getByRole('button', { name: /location/i }));
    expect(locations()).toEqual(['Aaa Bed', 'Zzz Bed']);
    // Second click: desc.
    await user.click(screen.getByRole('button', { name: /location/i }));
    expect(locations()).toEqual(['Zzz Bed', 'Aaa Bed']);
  });

  it('filters rows by text search across name/variety/location', async () => {
    useGardenStore.getState().reset();
    useUiStore.getState().reset();
    const garden = useGardenStore.getState().garden;
    const bed1 = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    bed1.label = 'North Bed';
    const bed2 = createStructure({ type: 'raised-bed', x: 5, y: 5, width: 4, length: 4 });
    bed2.label = 'South Bed';
    const cv = getAllCultivars()[0];
    const p1 = createPlanting({ parentId: bed1.id, x: 0, y: 0, cultivarId: cv.id });
    const p2 = createPlanting({ parentId: bed2.id, x: 0, y: 0, cultivarId: cv.id });
    useGardenStore.setState({
      garden: { ...garden, structures: [bed1, bed2], plantings: [p1, p2] },
    });
    const user = userEvent.setup();
    render(<PlantsListView />);
    expect(screen.getAllByRole('row')).toHaveLength(3); // header + 2
    await user.type(screen.getByPlaceholderText(/search/i), 'south');
    expect(screen.getAllByRole('row')).toHaveLength(2); // header + 1
    expect(screen.getByText('South Bed')).toBeDefined();
  });

  it('filters by stage', async () => {
    useGardenStore.getState().reset();
    useUiStore.getState().reset();
    const garden = useGardenStore.getState().garden;
    const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
    bed.label = 'Bed';
    const cv = getAllCultivars()[0];
    const inBed = { parentId: bed.id, x: 0, y: 0, cultivarId: cv.id };
    const planned = createPlanting(inBed);
    const planted = createPlanting({ ...inBed, plantedOn: '2027-05-04' });
    const finished = createPlanting({ ...inBed, plantedOn: '2020-05-04', outOn: '2020-10-01' });
    useGardenStore.setState({
      garden: {
        ...garden,
        structures: [bed],
        plantings: [planned, planted, finished],
        nursery: {
          trays: [
            {
              id: 't',
              label: 'Tray',
              rows: 1,
              cols: 1,
              cellSize: 'medium',
              cellPitchIn: 1.5,
              widthIn: 5,
              heightIn: 5,
              slots: [{ state: 'sown', seedlingId: 's' }],
            },
          ],
          seedlings: [
            { id: 's', cultivarId: cv.id, trayId: 't', row: 0, col: 0, labelOverride: null },
          ],
        },
      },
    });
    const user = userEvent.setup();
    render(<PlantsListView />);
    const stages = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((tr) => within(tr).getAllByRole('cell')[5].textContent);
    expect(stages()).toEqual(['Planned', 'Planted', 'Finished', 'Seedling']);
    for (const stage of ['Planned', 'Planted', 'Finished', 'Seedling']) {
      await user.click(screen.getByRole('button', { name: stage }));
      expect(stages()).toEqual([stage]);
    }
    await user.click(screen.getByRole('button', { name: 'All' }));
    expect(stages()).toHaveLength(4);

    act(() =>
      useGardenStore.setState(({ garden }) => {
        const seedlings = garden.nursery.seedlings.map((s) => ({
          ...s,
          hardeningSince: '2027-04-27',
        }));
        return { garden: { ...garden, nursery: { ...garden.nursery, seedlings } } };
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Seedling' }));
    expect(stages()).toEqual(['Seedling, hardening off']);
  });

  it('row click selects on canvas and does not close the modal', async () => {
    const { planting } = seedGarden();
    useUiStore.getState().setPlantsModalOpen(true);
    const user = userEvent.setup();
    render(<PlantsListView />);
    const row = screen.getByRole('row', { name: new RegExp(planting.label, 'i') });
    await user.click(row);
    expect(useUiStore.getState().selectedIds).toEqual([planting.id]);
    expect(useUiStore.getState().plantsModalOpen).toBe(true);
  });

  it('hides and shows columns via the column editor and persists to localStorage', async () => {
    seedGarden();
    const user = userEvent.setup();
    render(<PlantsListView />);
    expect(screen.getByRole('columnheader', { name: /variety/i })).toBeDefined();
    await user.click(screen.getByRole('button', { name: /columns/i }));
    await user.click(screen.getByRole('checkbox', { name: 'Variety' }));
    expect(screen.queryByRole('columnheader', { name: /variety/i })).toBeNull();
    const stored = JSON.parse(window.localStorage.getItem('plantsListView.visibleColumns') ?? '[]');
    expect(stored).not.toContain('variety');
  });

  it('closes the column menu on the first Escape, and the dialog on the next', async () => {
    seedGarden();
    useUiStore.getState().setPlantsModalOpen(true);
    const user = userEvent.setup();
    render(<PlantsModal />);
    await user.click(screen.getByRole('button', { name: /columns/i }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('checkbox', { name: /variety/i })).toBeNull();
    expect(useUiStore.getState().plantsModalOpen).toBe(true);
    await user.keyboard('{Escape}');
    expect(useUiStore.getState().plantsModalOpen).toBe(false);
  });

  it('honors localStorage visible-columns set on mount', () => {
    window.localStorage.setItem('plantsListView.visibleColumns', JSON.stringify(['name', 'rowId']));
    seedGarden();
    render(<PlantsListView />);
    expect(screen.getByRole('columnheader', { name: /^id$/i })).toBeDefined();
    // 'variety' was in the defaults but is not in our explicit list — should be hidden.
    expect(screen.queryByRole('columnheader', { name: /variety/i })).toBeNull();
  });

  it('seedling row click switches to nursery mode and selects the tray', async () => {
    useGardenStore.getState().reset();
    useUiStore.getState().reset();
    const garden = useGardenStore.getState().garden;
    const cv = getAllCultivars()[0];
    useGardenStore.setState({
      garden: {
        ...garden,
        nursery: {
          trays: [
            {
              id: 'tray1',
              label: 'My Tray',
              rows: 1,
              cols: 1,
              cellSize: 'medium',
              cellPitchIn: 1.5,
              widthIn: 5,
              heightIn: 5,
              slots: [{ state: 'sown', seedlingId: 'seed1' }],
            },
          ],
          seedlings: [
            {
              id: 'seed1',
              cultivarId: cv.id,
              trayId: 'tray1',
              row: 0,
              col: 0,
              labelOverride: null,
            },
          ],
        },
      },
    });
    useUiStore.getState().setAppMode('garden');
    const user = userEvent.setup();
    render(<PlantsListView />);
    const row = screen.getByRole('row', { name: new RegExp(cv.name, 'i') });
    await user.click(row);
    expect(useUiStore.getState().appMode).toBe('nursery');
    expect(useUiStore.getState().currentTrayId).toBe('tray1');
    expect(useUiStore.getState().selectedIds).toEqual(['seed1']);
  });

  it('planting row click does not change app mode', async () => {
    const { planting } = seedGarden();
    useUiStore.getState().setAppMode('garden');
    const user = userEvent.setup();
    render(<PlantsListView />);
    const row = screen.getByRole('row', { name: new RegExp(planting.label, 'i') });
    await user.click(row);
    expect(useUiStore.getState().appMode).toBe('garden');
    expect(useUiStore.getState().selectedIds).toEqual([planting.id]);
  });

  it('planting row click opens the garden view, so that nothing is selected out of sight', async () => {
    const { planting } = seedGarden();
    useUiStore.getState().setAppMode('nursery');
    render(<PlantsListView />);
    await userEvent.click(screen.getByRole('row', { name: new RegExp(planting.label, 'i') }));
    expect(useUiStore.getState()).toMatchObject({
      appMode: 'garden',
      selectedIds: [planting.id],
    });
  });

  it('row click leaves the view where it is when it is already the right one', async () => {
    const { planting } = seedGarden();
    render(<PlantsListView />);
    await userEvent.click(screen.getByRole('row', { name: new RegExp(planting.label, 'i') }));
    expect(useUiStore.getState().gardenViewRequest).toBeNull();
  });

  it('dates each plant by its own sowing, and a seedling as started indoors', () => {
    window.localStorage.setItem(
      'plantsListView.visibleColumns',
      JSON.stringify(['name', 'stage', 'allActions']),
    );
    const { bed } = seedGarden();
    usePlanStore.setState({ plans: [], currentPlanId: null });
    const plans = usePlanStore.getState();
    const { id: planId, year } = plans.createPlan();
    plans.updatePlan(planId, {
      climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' },
    });
    const basil = { cultivarId: 'basil', cropId: 'basil' };
    plans.addEntries(planId, [basil, basil]);
    const [, second] = usePlanStore.getState().plans[0].entries;
    plans.updateEntry(planId, second.id, { method: 'direct', outdoorDate: `${year}-06-15` });
    const tray = createTray({ rows: 1, cols: 1, cellSize: 'medium', label: 'Tray' });
    const link = { cultivarId: 'basil', planEntryId: second.id };
    useGardenStore.setState(({ garden }) => ({
      garden: {
        ...garden,
        plantings: [createPlanting({ ...link, parentId: bed.id, x: 1, y: 1 })],
        nursery: { trays: [tray], seedlings: [createSeedling({ ...link, trayId: tray.id })] },
      },
    }));
    render(<PlantsListView />);
    const [inBed, inTray] = screen.getAllByRole('row', { name: 'Basil' });
    expect(inBed.textContent).toContain('Sow outdoors Jun 15');
    expect(inTray.textContent).toContain('Transplant outdoors Jun 15');
  });

  it('words a next action by its date, or by its deadline once that has passed', () => {
    const { bed } = seedGarden();
    const plan = createPlan({ id: 'plan', name: 'Test', year: 2027 });
    plan.climate = { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' };
    usePlanStore.setState({ plans: [plan], currentPlanId: plan.id });
    useGardenStore.setState(({ garden }) => ({
      garden: {
        ...garden,
        plantings: [createPlanting({ parentId: bed.id, x: 1, y: 1, cultivarId: 'tomato.roma' })],
      },
    }));
    const nextOn = (today: string) => {
      vi.setSystemTime(new Date(`${today}T12:00:00`));
      const { unmount } = render(<PlantsListView />);
      const text = within(screen.getByRole('row', { name: 'Tomato, Roma' })).getAllByRole('cell')[9]
        .textContent;
      unmount();
      return text;
    };
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      expect(nextOn('2027-01-01')).toBe('Order seeds (Feb 16)');
      expect(nextOn('2027-03-01')).toBe('Order seeds (now)');
      expect(nextOn('2027-05-01')).toBe('Harden off (before transplanting)');
      expect(nextOn('2027-05-06')).toBe('Transplant outdoors (by May 8)');
      expect(nextOn('2027-05-09')).toBe('—');
    } finally {
      vi.useRealTimers();
    }
  });

  it('says why seedlings in no tray have no dates, once for each cultivar', () => {
    seedGarden();
    const note = () => screen.queryByText(/in no tray/i)?.textContent;
    const { unmount } = render(<PlantsListView />);
    expect(note()).toBeUndefined();
    unmount();
    const loose = () => createSeedling({ cultivarId: 'basil' });
    useGardenStore.setState(({ garden }) => ({
      garden: { ...garden, nursery: { trays: [], seedlings: [loose(), loose()] } },
    }));
    render(<PlantsListView />);
    expect(note()).toBe(
      'Seedlings in no tray have no dates: Basil. To remove one, select it, close this list, and press Delete.',
    );
  });

  it('links to the Plan screen and names plants with no dates when no climate is set', async () => {
    usePlanStore.setState({ plans: [], currentPlanId: null });
    const { cv } = seedGarden();
    render(<PlantsListView />);
    expect(screen.getByText(`No dates for: ${cv.name}`)).toBeDefined();
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Set your frost dates in the season plan' }));
    expect(useUiStore.getState().planOpen).toBe(true);
  });
});
