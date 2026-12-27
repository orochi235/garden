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

  it("shows the plan's flags below the schedule, in a card's words, with their plants", () => {
    setPlan({ ...FROSTS, zone: '2b' });
    const plan = usePlanStore.getState().plans[0];
    usePlanStore.getState().addEntries(plan.id, [{ cultivarId: 'tomato.roma', cropId: 'tomato' }]);
    const [entry] = usePlanStore.getState().plans[0].entries;
    usePlanStore.getState().updateEntry(plan.id, entry.id, { outdoorDate: '2027-06-30' });
    render(
      <ScheduleView
        plants={[
          ROMA,
          { id: 'a', cultivarId: 'asparagus' },
          { id: 'b', cultivarId: 'asparagus' },
          { id: 'c', cultivarId: 'rhubarb', label: 'Pie patch' },
          { id: 'd', cultivarId: 'lemongrass' },
        ]}
      />,
    );
    const late = screen.getByText('Later than the dates our sources give: My Roma');
    const cold = screen.getByText("Won't survive a zone 2b winter outdoors: Asparagus; Pie patch");
    expect(late.className).not.toBe(cold.className);
    expect(late.compareDocumentPosition(screen.getByRole('tablist'))).toBe(
      Node.DOCUMENT_POSITION_PRECEDING,
    );
    expect(screen.getByText('No dates for: Lemongrass')).toBeDefined();
    expect(screen.queryByText(/no timing data/i)).toBeNull();
  });

  it('says which sowing a flag is for, where the plan has several', () => {
    setPlan(FROSTS);
    const { plans, addEntries, updateEntry } = usePlanStore.getState();
    const basil = { cultivarId: 'basil', cropId: 'basil' };
    addEntries(plans[0].id, [basil, basil]);
    const [first, second] = usePlanStore.getState().plans[0].entries;
    updateEntry(plans[0].id, second.id, { outdoorDate: '2027-03-01' });
    const plants = [first, second, second].map((entry, i) => ({
      id: `b${i}`,
      cultivarId: 'basil',
      planEntryId: entry.id,
    }));
    render(<ScheduleView plants={plants} />);
    const flag = 'Outside the usual window for your frost dates';
    expect(screen.getByText(`${flag}: Basil (Transplant outdoors Mar 1)`)).toBeDefined();
  });

  const BASILS = Array.from({ length: 12 }, (_, i) => ({ id: `b${i}`, cultivarId: 'basil' }));

  it('gives twelve plants of one cultivar one row for each step, with the count', () => {
    setPlan(FROSTS);
    render(
      <ScheduleView plants={[...BASILS, { ...BASILS[0], id: 'own', label: 'By the door' }]} />,
    );
    const steps = screen.getAllByText('· Basil (12)').length;
    expect(steps).toBe(4);
    expect(screen.getAllByText('· By the door')).toHaveLength(steps);
  });

  it('counts plants with an empty label along with those labeled by their cultivar', () => {
    setPlan(FROSTS);
    render(
      <ScheduleView
        plants={[
          { id: 'a', cultivarId: 'basil', label: '' },
          { id: 'b', cultivarId: 'basil', label: 'Basil' },
        ]}
      />,
    );
    expect(screen.getAllByText('· Basil (2)')).toHaveLength(4);
  });

  it('gives each sowing of a cultivar its own rows, with its unlinked plants in the first', () => {
    setPlan(FROSTS);
    const { id: planId } = usePlanStore.getState().plans[0];
    const basil = { cultivarId: 'basil', cropId: 'basil' };
    usePlanStore.getState().addEntries(planId, [basil, basil]);
    const [first, second] = usePlanStore.getState().plans[0].entries;
    usePlanStore.getState().updateEntry(planId, second.id, { outdoorDate: '2027-06-15' });
    const linked = (id: string, planEntryId: string) => ({ ...basil, id, planEntryId });
    render(
      <ScheduleView
        plants={[
          ...BASILS.slice(0, 3),
          linked('x', first.id),
          linked('y', 'gone'),
          linked('z', second.id),
        ]}
      />,
    );
    expect(screen.getAllByText('· Basil (5)')).toHaveLength(4);
    expect(screen.getAllByText('· Basil')).toHaveLength(4);
    expect(screen.getByText('May 4')).toBeDefined();
    expect(screen.getByText('Jun 15')).toBeDefined();
  });

  it('draws one calendar bar for them, named with the count', () => {
    setPlan(FROSTS);
    render(<ScheduleView plants={BASILS} defaultTab="calendar" />);
    expect(screen.getAllByTitle('Basil (12) · Order seeds')).toHaveLength(1);
    expect(screen.queryByText(/more$/)).toBeNull();
  });

  it('offers a larger view, on the tab that is showing, only where one can be opened', async () => {
    setPlan(FROSTS);
    const onEnlarge = vi.fn();
    const { rerender } = render(<ScheduleView plants={[ROMA]} />);
    expect(screen.queryByRole('button', { name: 'Larger' })).toBeNull();
    rerender(<ScheduleView plants={[ROMA]} onEnlarge={onEnlarge} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Calendar' }));
    await user.click(screen.getByRole('button', { name: 'Larger' }));
    expect(onEnlarge).toHaveBeenCalledWith('calendar');
  });

  it('puts the details after the month whose day was picked', async () => {
    setPlan(FROSTS);
    render(<ScheduleView plants={BASILS} defaultTab="calendar" />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Full season' }));
    await user.click(screen.getAllByTitle('Basil (12) · Order seeds')[0]);
    const details = screen.getByRole('dialog', { name: 'Schedule details' });
    const follows = (title: string) =>
      Boolean(
        details.compareDocumentPosition(screen.getByText(title)) & Node.DOCUMENT_POSITION_PRECEDING,
      );
    expect(follows('March 2027')).toBe(true);
    expect(follows('April 2027')).toBe(false);
  });
});
