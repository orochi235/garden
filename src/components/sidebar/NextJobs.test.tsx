import { type Climate, EMPTY_CLIMATE, type PlanEntry } from '@eric/planner';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PlantRef, Stage } from '../../model/planLinks';
import { useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { NextJobs } from './NextJobs';

const FROSTS: Climate = { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' };
const ROMA: PlanEntry = { id: 't', cultivarId: 'tomato.roma', cropId: 'tomato' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 1));
  localStorage.clear();
  usePlanStore.setState({ plans: [], currentPlanId: null });
  useGardenStore.getState().reset();
  useUiStore.getState().reset();
});
afterEach(() => vi.useRealTimers());

function setPlan(entries: PlanEntry[], climate = FROSTS) {
  usePlanStore.getState().addPlan({
    id: 'p',
    version: 1,
    name: '2027 plan',
    year: 2027,
    orderLeadWeeks: 3,
    climate,
    entries,
  });
}

/** `count` plants of one cultivar, in one stage. */
const plants = (cultivarId: string, stage: Stage = 'planned', count = 1, planEntryId?: string) =>
  Array.from(
    { length: count },
    (_, i): PlantRef => ({
      id: `${cultivarId}-${planEntryId}-${stage}-${i}`,
      cultivarId,
      stage,
      parentId: 'x',
      planEntryId,
    }),
  );

/** Lists what is due on a day. The garden itself is empty, so nothing is sown for these plants. */
function show(scope: PlantRef[], today = '2027-01-01') {
  vi.setSystemTime(new Date(`${today}T12:00:00`));
  return render(<NextJobs scope={scope} name="Bed A" />);
}
/** Each row's parts: the job, when, and the crop. */
const rows = () =>
  screen
    .queryAllByRole('listitem')
    .map((row) => [...row.querySelectorAll('span')].map((part) => part.textContent));
const text = () => screen.getByRole('region', { name: 'Next' }).textContent;

it('names each job, its crop, count, and date', () => {
  setPlan([ROMA]);
  // One plant needs no count.
  show([...plants('tomato.roma', 'seedling', 4), ...plants('carrot')], '2027-04-06');
  expect(rows()).toEqual([
    ['Order now', 'Carrot'],
    ['Sow outdoors', 'Apr 6', 'Carrot'],
    ['Harden off', 'Apr 27', 'Tomato, Roma (4)'],
    ['Transplant outdoors', 'May 4', 'Tomato, Roma (4)'],
  ]);
});

it('words a deadline', () => {
  setPlan([ROMA]);
  const { unmount } = show(plants('tomato.roma'), '2027-05-06');
  expect(rows()).toEqual([
    ['Harden off', 'before transplanting', 'Tomato, Roma'],
    ['Transplant outdoors', 'by May 8', 'Tomato, Roma'],
  ]);
  unmount();
  show(plants('tomato.roma'), '2027-03-01');
  expect(rows()[0]).toEqual(['Order now', 'Tomato, Roma']);
});

it('tells two sowings of one cultivar apart where their jobs read the same', () => {
  setPlan([
    { ...ROMA, outdoorDate: '2027-05-01' },
    { ...ROMA, id: 't2', outdoorDate: '2027-05-02' },
  ]);
  show(
    [...plants('tomato.roma', 'planned', 2, 't'), ...plants('tomato.roma', 'planned', 3, 't2')],
    '2027-03-01',
  );
  expect(rows().slice(0, 2)).toEqual([
    ['Order now', 'Tomato, Roma (2) · outdoors May 1'],
    ['Order now', 'Tomato, Roma (3) · outdoors May 2'],
  ]);
});

it('shows five jobs and leaves the rest to the full schedule', async () => {
  setPlan([ROMA]);
  show([...plants('tomato.roma'), ...plants('basil')]);
  expect(rows()).toHaveLength(5);
  await userEvent.setup().click(screen.getByRole('button', { name: 'Full schedule' }));
  const dialog = screen.getByRole('dialog', { name: 'Bed A schedule' });
  expect(within(dialog).getAllByText('· Tomato, Roma')).toHaveLength(4);
  expect(within(dialog).getAllByText('· Basil')).toHaveLength(4);
});

it('says when nothing is due', () => {
  setPlan([ROMA]);
  const { unmount } = show(plants('tomato.roma', 'planted', 2));
  expect(rows()).toEqual([]);
  expect(screen.getByText('Nothing due.')).toBeDefined();
  // Its dates are still there to see.
  expect(screen.getByRole('button', { name: 'Full schedule' })).toBeDefined();
  unmount();
  show([]);
  expect(text()).toBe('NextNothing due.');
});

it('says a crop has no indoor timing', () => {
  setPlan([]);
  const { unmount } = show(plants('carrot', 'seedling', 2));
  expect(screen.getByText('No indoor timing for this crop')).toBeDefined();
  expect(text()).not.toMatch(/Nothing due|No dates for/);
  unmount();
  // Among other crops, it is named.
  show([...plants('carrot', 'seedling'), ...plants('basil', 'seedling')]);
  expect(screen.getByText('No indoor timing for: Carrot')).toBeDefined();
});

it('names crops with no dates, and does not say that nothing is due for them', () => {
  setPlan([ROMA], { ...EMPTY_CLIMATE, frostPattern: 'frost-free' });
  const { unmount } = show([...plants('tomato.roma', 'planned', 2), ...plants('gone.away')]);
  expect(screen.getByText('No dates for: Tomato, Roma; gone.away')).toBeDefined();
  expect(text()).not.toContain('Nothing due');
  unmount();
  // Planted, they are waiting for nothing.
  show(plants('tomato.roma', 'planted'));
  expect(screen.queryByText(/No dates for/)).toBeNull();
});

it('links to the frost dates when they are missing', async () => {
  setPlan([ROMA], EMPTY_CLIMATE);
  const { unmount } = show(plants('tomato.roma'));
  expect(text()).not.toMatch(/Nothing due|No dates for/);
  await userEvent
    .setup()
    .click(screen.getByRole('button', { name: 'Set your frost dates in the season plan' }));
  expect(useUiStore.getState()).toMatchObject({ planOpen: true, planFocus: 'climate' });
  unmount();
  // Nothing here waits on them.
  show(plants('tomato.roma', 'planted'));
  expect(screen.queryByRole('button', { name: /frost dates/ })).toBeNull();
});

it('asks for frost dates before there is a plan', () => {
  show(plants('tomato.roma'));
  expect(screen.getByRole('button', { name: /frost dates/ })).toBeDefined();
});
