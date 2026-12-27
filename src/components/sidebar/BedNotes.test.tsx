import { EMPTY_CLIMATE, type PlanEntry } from '@eric/planner';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('crops in one place at once', () => {
  const PEAS = { id: 'p', cultivarId: 'peas', cropId: 'peas', outdoorDate: '2027-03-23' };
  const TOMATO = { id: 't', cultivarId: 'tomato', cropId: 'tomato', outdoorDate: '2027-07-04' };
  const LAST = '2027-07-20';
  const list = () => screen.queryByRole('region', { name: 'In the same place at once' });
  const lines = () =>
    within(list()!)
      .getAllByRole('listitem')
      .map((li) => li.firstChild?.textContent);
  const DONE = { name: 'Mark as finished: Peas' };

  function setPlan(...entries: PlanEntry[]) {
    const climate = { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14' };
    const fields = { version: 1 as const, name: '', year: 2027, orderLeadWeeks: 3 };
    usePlanStore.setState({
      plans: [{ id: 'plan', ...fields, climate, entries }],
      currentPlanId: 'plan',
    });
  }
  const tomato = (fields: Partial<Planting> = {}) =>
    plant('b', { cultivarId: 'tomato', ...fields });

  it('lists them with the days they share, and selects them wherever they are hidden', () => {
    setPlan({ ...PEAS, outDate: LAST }, TOMATO);
    open(plant('a'), tomato(), plant('clear', { x: 0.2, y: 0.2 }));
    expect(lines()).toEqual(['Peas and Tomato, Jul 4 – Jul 20']);
    act(() => useUiStore.getState().setGardenDate('2027-09-01'));
    fireEvent.click(screen.getByRole('button', { name: /^Peas and Tomato/ }));
    expect(useUiStore.getState()).toMatchObject({ gardenDate: null, selectedIds: ['a', 'b'] });
  });

  it('gives no dates where none are known, and names a crop once', () => {
    open(plant('a'), tomato());
    expect(lines()).toEqual(['Peas and Tomato']);
    act(() =>
      setPlan(
        { ...PEAS, outDate: LAST },
        { ...PEAS, id: 'q', outdoorDate: '2027-04-01', outDate: LAST },
      ),
    );
    act(() => {
      const { garden, loadGarden } = useGardenStore.getState();
      loadGarden({
        ...garden,
        plantings: [plant('a', { planEntryId: 'p' }), plant('b', { planEntryId: 'q' })],
      });
      useUiStore.getState().setSelection([bed.id]);
    });
    expect(lines()).toEqual(['Two sowings of Peas, Apr 1 – Jul 20']);
  });

  it('says nothing of crops that follow each other', () => {
    setPlan({ ...PEAS, outDate: '2027-07-04' }, TOMATO);
    open(plant('a'), tomato());
    expect(list()).toBeNull();
  });

  it('marks planted peas finished once the day of the tomatoes has come', () => {
    setPlan(PEAS, TOMATO);
    open(plant('a', { plantedOn: '2027-03-23', outOn: LAST }), tomato());
    fireEvent.click(screen.getByRole('button', DONE));
    expect(useGardenStore.getState().garden.plantings[0].outOn).toBe('2027-07-10');
    expect(useUiStore.getState().notice).toMatchObject({
      text: '1 finished: Peas',
      plantIds: ['a'],
    });
    expect(list()).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
    // And now it is the tomatoes' turn.
    expect(screen.getByRole('button', { name: 'Mark 1 as planted' })).toBeTruthy();
  });

  it('gives the focus to the sidebar as its panel goes', () => {
    setPlan({ ...PEAS, outDate: LAST }, TOMATO);
    const plantings = [plant('a'), tomato(), plant('old', OLD)];
    useGardenStore.getState().loadGarden({ ...blankGarden(), structures: [bed], plantings });
    for (const name of [/^Peas and Tomato/, 'Show plants from other seasons']) {
      useUiStore.getState().setSelection([bed.id]);
      const { unmount } = render(
        <div data-testid="sidebar" tabIndex={-1}>
          <PropertiesPanel />
        </div>,
      );
      const button = screen.getByRole('button', { name });
      button.focus();
      fireEvent.click(button);
      expect(document.activeElement).toBe(screen.getByTestId('sidebar'));
      unmount();
    }
  });

  it('finishes nothing on a locked layer, and says why once', () => {
    setPlan(PEAS, TOMATO);
    open(plant('a', { plantedOn: '2027-03-23', outOn: LAST }), tomato());
    act(() => useUiStore.getState().setLayerLocked('plantings', true));
    expect(screen.getByRole('button', DONE)).toHaveProperty('disabled', true);
    expect(screen.getAllByText('The plants layer is locked.')).toHaveLength(1);
  });
});
