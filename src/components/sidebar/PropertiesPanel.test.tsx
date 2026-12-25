import { EMPTY_CLIMATE } from '@eric/planner';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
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
