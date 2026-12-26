import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { useKeyboardActionDispatch } from '../../actions/useKeyboardActionDispatch';
import { createTray } from '../../model/nursery';
import { createPlanting, createStructure } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { Sidebar } from './Sidebar';

const store = () => useGardenStore.getState();
const plantedOn = () => store().garden.plantings[0].plantedOn;
const seedlings = () => store().garden.nursery.seedlings.length;

const clipboard = { copy: () => {}, cut: () => {}, paste: () => {}, isEmpty: () => true };
const ctx = { clipboard };
function Window() {
  useKeyboardActionDispatch(ctx);
  return <Sidebar />;
}

beforeEach(() => {
  localStorage.clear();
  useUiStore.getState().reset();
});

it('takes back a date being typed, and then the tray change before it, in its own view', () => {
  const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
  const tray = createTray({ rows: 1, cols: 1, cellSize: 'medium', label: 'Tray 1' });
  const plant = createPlanting({ parentId: bed.id, x: 1, y: 1, cultivarId: 'basil' });
  store().loadGarden({
    ...blankGarden(),
    structures: [bed],
    plantings: [{ ...plant, plantedOn: '2027-05-04' }],
    nursery: { trays: [tray], seedlings: [] },
  });
  useUiStore.getState().setAppMode('nursery');
  store().sowCell(tray.id, 0, 0, 'basil');
  useUiStore.getState().setAppMode('garden');
  useUiStore.getState().select(plant.id);

  render(<Window />);
  const date = () => screen.getByLabelText<HTMLInputElement>('Planted date');
  act(() => date().focus());
  fireEvent.keyDown(date(), { key: '1' });
  fireEvent.input(date(), { target: { value: '2027-05-12' } });

  fireEvent.keyDown(date(), { key: 'Meta', metaKey: true });
  fireEvent.keyDown(date(), { key: 'z', metaKey: true });
  expect([plantedOn(), date().value]).toEqual(['2027-05-04', '2027-05-04']);
  expect([useUiStore.getState().appMode, seedlings()]).toEqual(['garden', 1]);

  // The field goes with the garden view, and has nothing left to save.
  fireEvent.keyDown(date(), { key: '1' });
  act(() => store().undo());
  expect([useUiStore.getState().appMode, seedlings()]).toEqual(['nursery', 0]);
  expect(screen.queryByLabelText('Planted date')).toBeNull();
  expect(screen.getByRole('heading', { name: 'Tray 1' })).toBeDefined();
  expect([plantedOn(), store().canUndo()]).toEqual(['2027-05-04', false]);

  act(() => store().redo());
  act(() => store().redo());
  expect([useUiStore.getState().appMode, seedlings(), plantedOn()]).toEqual([
    'garden',
    1,
    '2027-05-12',
  ]);
  expect(date().value).toBe('2027-05-12');
});
