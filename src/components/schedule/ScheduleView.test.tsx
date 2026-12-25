import { type Climate, EMPTY_CLIMATE } from '@eric/planner';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getCultivar } from '../../model/cultivars';
import { useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { ScheduleView } from './ScheduleView';

const FROSTS: Climate = { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' };
const PROMPT = { name: 'Set your frost dates in the season plan' };
const ROMA = { id: 'p1', cultivarId: 'tomato.roma', label: 'My Roma' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 1));
  localStorage.clear();
  usePlanStore.setState({ plans: [], currentPlanId: null });
  useUiStore.getState().reset();
});

afterEach(() => vi.useRealTimers());

function setPlan(climate: Climate) {
  const plan = usePlanStore.getState().createPlan();
  usePlanStore.getState().updatePlan(plan.id, { climate });
}

describe('ScheduleView', () => {
  it('says so when no plants are supplied', () => {
    render(<ScheduleView plants={[]} />);
    expect(screen.getByText(/no plants/i)).toBeDefined();
  });

  it("shows a plant's steps from the season plan", () => {
    setPlan(FROSTS);
    render(<ScheduleView plants={[ROMA]} />);
    expect(screen.getByText(/transplant outdoors/i)).toBeDefined();
    expect(screen.getByText('May 4')).toBeDefined();
    expect(screen.getAllByText(/my roma/i)).toHaveLength(4);
    expect(screen.queryByRole('button', PROMPT)).toBeNull();
    expect(screen.queryByText(/no dates for/i)).toBeNull();
    expect(screen.queryByLabelText(/target transplant/i)).toBeNull();
  });

  it("dates and names a cultivar that is only in the garden's collection", () => {
    const roma = getCultivar('tomato.roma');
    if (!roma) throw new Error('no Roma');
    useGardenStore.getState().setCollection([{ ...roma, id: 'tomato.mine', name: 'Mine' }]);
    setPlan(FROSTS);
    render(<ScheduleView plants={[{ id: 'p1', cultivarId: 'tomato.mine' }]} />);
    expect(screen.getAllByText('· Mine')).toHaveLength(4);
    expect(screen.queryByText(/no dates for/i)).toBeNull();
  });

  it('offers the flat, by-date, and by-plant views', () => {
    setPlan(FROSTS);
    render(<ScheduleView plants={[ROMA]} />);
    expect(screen.getByRole('button', { name: /flat/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /by date/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /by plant/i })).toBeDefined();
  });

  it.each([
    ['no plan', undefined],
    ['no last frost', EMPTY_CLIMATE],
  ])('links to the Plan screen with %s', async (_, climate) => {
    if (climate) setPlan(climate);
    render(<ScheduleView plants={[ROMA]} />);
    expect(screen.getByText('No dates for: My Roma')).toBeDefined();
    expect(screen.queryByText(/target transplant/i)).toBeNull();
    await userEvent.setup().click(screen.getByRole('button', PROMPT));
    expect(useUiStore.getState().planOpen).toBe(true);
  });

  it('does not ask a frost-free garden for frost dates', () => {
    setPlan({ ...EMPTY_CLIMATE, frostPattern: 'frost-free' });
    render(<ScheduleView plants={[ROMA]} />);
    expect(screen.queryByRole('button', PROMPT)).toBeNull();
    expect(screen.getByText('No dates for: My Roma')).toBeDefined();
  });

  it('names each skipped plant once', () => {
    setPlan(FROSTS);
    render(
      <ScheduleView
        plants={[
          { id: 'a', cultivarId: 'lemongrass' },
          { id: 'b', cultivarId: 'lemongrass' },
          { id: 'c', cultivarId: 'does-not-exist' },
          ROMA,
        ]}
      />,
    );
    expect(screen.getByText('No dates for: Lemongrass; does-not-exist')).toBeDefined();
  });

  it("calls a skipped plant with a cleared label by its cultivar's name", () => {
    setPlan(FROSTS);
    render(<ScheduleView plants={[{ id: 'a', cultivarId: 'lemongrass', label: '' }]} />);
    expect(screen.getByText('No dates for: Lemongrass')).toBeDefined();
  });
});
