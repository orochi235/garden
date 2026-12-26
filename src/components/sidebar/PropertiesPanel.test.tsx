import { EMPTY_CLIMATE } from '@eric/planner';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
import { createPlanting } from '../../model/types';
import { useGardenStore } from '../../store/gardenStore';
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
  await user.click(screen.getByRole('button', { name: 'Schedule' }));
  await user.click(screen.getByRole('button', { name: 'Larger' }));
  const dialog = screen.getByRole('dialog', { name: `${bed.label} schedule` });
  expect(within(dialog).getAllByText('· Basil').length).toBeGreaterThan(1);
  await user.keyboard('{Escape}');
  expect(dialog.isConnected).toBe(false);
  expect(screen.getByRole('button', { name: 'Larger' })).toBeDefined();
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
  await userEvent.setup().click(screen.getByRole('button', { name: 'Schedule' }));
  expect(screen.getByText('Jun 15').parentElement?.textContent).toContain('Transplant outdoors');
});
