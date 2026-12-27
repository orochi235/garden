import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPlanting, createStructure, type Planting } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { PropertiesPanel } from './PropertiesPanel';

const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
const plant = (id: string, fields: Partial<Planting> = {}): Planting => ({
  ...createPlanting({ parentId: bed.id, cultivarId: 'peas', x: 2, y: 2 }),
  id,
  ...fields,
});
const OLD = { plantedOn: '2026-04-01', outOn: '2026-06-01' };

function open(...plantings: Planting[]) {
  useGardenStore.getState().loadGarden({ ...blankGarden(), structures: [bed], plantings });
  useUiStore.getState().setSelection([bed.id]);
  render(<PropertiesPanel />);
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2027, 6, 10), toFake: ['Date'] });
  useUiStore.getState().reset();
  usePlanStore.setState({ plans: [], currentPlanId: null });
});
afterEach(() => {
  vi.useRealTimers();
  useUiStore.getState().reset();
});

it("counts a bed's plants from other seasons, whatever day is shown, and shows them", () => {
  open(plant('now'), plant('a', OLD), plant('b', OLD));
  expect(screen.getByText('2 plants from other seasons')).toBeTruthy();
  act(() => useUiStore.getState().setGardenDate('2027-07-10'));
  expect(screen.getByText('2 plants from other seasons')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Show plants from other seasons' }));
  expect(useUiStore.getState()).toMatchObject({
    gardenDate: '2026-04-01',
    selectedIds: ['a', 'b'],
  });
});

it('counts one, and says nothing with none', () => {
  open(plant('now'), plant('a', OLD));
  expect(screen.getByText('1 plant from another season')).toBeTruthy();
  act(() => useGardenStore.getState().removePlanting('a'));
  expect(screen.queryByText(/from (another|other) season/)).toBeNull();
});
