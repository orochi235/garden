import { beforeEach, expect, it } from 'vitest';
import { createSeedling, createTray, setCell } from '../../model/nursery';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { resolveAction } from '../dispatch';
import { allActions } from '../registry';
import { getActiveScopePath } from '../scopes';
import type { ActionContext } from '../types';

const ctx: ActionContext = {
  clipboard: { copy: () => {}, cut: () => {}, paste: () => {}, isEmpty: () => true },
};
const ui = () => useUiStore.getState();

/** A seedling for each letter, named by it, and an empty cell for each dot. */
function load(...rows: string[]) {
  let tray = createTray({
    rows: rows.length,
    cols: rows[0].length,
    cellSize: 'medium',
    label: 'T',
  });
  const seedlings = rows.flatMap((cells, row) =>
    [...cells].flatMap((id, col) => {
      if (id === '.') return [];
      tray = setCell(tray, row, col, { state: 'sown', seedlingId: id });
      return [{ ...createSeedling({ cultivarId: 'basil', trayId: tray.id, row, col }), id }];
    }),
  );
  // Out of order, as they are once some have been moved.
  const nursery = { trays: [tray], seedlings: seedlings.reverse() };
  useGardenStore.getState().loadGarden({ ...blankGarden(), nursery });
  ui().setAppMode('nursery');
  ui().setCurrentTrayId(tray.id);
}

/** Presses an arrow key, and returns what is then selected. */
function press(way: 'Up' | 'Down' | 'Left' | 'Right', shiftKey = false) {
  const event = new KeyboardEvent('keydown', { key: `Arrow${way}`, shiftKey });
  resolveAction(event, getActiveScopePath(), allActions, ctx)?.execute(ctx);
  return ui().selectedIds.join('');
}

beforeEach(() => {
  useGardenStore.getState().reset();
  ui().reset();
});

it('goes through every seedling in the tray, a row at a time, and stops at the ends', () => {
  load('a.b', '...', '.c.', 'd..');
  expect([1, 2, 3, 4, 5].map(() => press('Right'))).toEqual(['a', 'b', 'c', 'd', 'd']);
  expect([1, 2, 3, 4].map(() => press('Left'))).toEqual(['c', 'b', 'a', 'a']);
});

it('goes up and down to the nearest in the next row that has any', () => {
  load('a.b', '...', '.cd', 'e..');
  ui().select('b');
  expect(press('Down')).toBe('d');
  expect(press('Down')).toBe('e');
  expect(press('Down')).toBe('e');
  expect(press('Up')).toBe('c');
  expect(press('Up')).toBe('a');
});

it('adds to the selection with Shift, and goes on from the last', () => {
  load('abc', 'def');
  ui().select('a');
  expect(press('Right', true)).toBe('ab');
  expect(press('Down', true)).toBe('abe');
  expect(press('Left', true)).toBe('abed');
  expect(press('Up', true)).toBe('beda');
  expect(press('Right')).toBe('b');
});

it('starts at the first when what is selected is in another tray or nothing is', () => {
  load('.a', 'b.');
  expect(press('Down')).toBe('a');
  ui().select('elsewhere');
  expect(press('Left', true)).toBe('a');
});

it('changes the layer in the garden view, and selects nothing', () => {
  load('ab');
  ui().setAppMode('garden');
  ui().setActiveLayer('structures');
  expect(press('Down')).toBe('');
  expect(ui().activeLayer).toBe('zones');
});
