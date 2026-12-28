import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSeedling, createTray, type Seedling, setCell } from '../../model/nursery';
import { createStructure } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { createGardenClipboard } from './gardenClipboard';

const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });

function setup(copied: boolean) {
  const ops = { copy: vi.fn(() => copied), paste: vi.fn(), isEmpty: vi.fn(() => !copied) };
  return { ops, clipboard: createGardenClipboard(ops) };
}

describe('createGardenClipboard', () => {
  beforeEach(() => {
    useGardenStore.getState().reset();
    useUiStore.getState().reset();
    useGardenStore.getState().loadGarden({ ...blankGarden(), structures: [bed] });
    useUiStore.getState().select(bed.id);
  });

  it('cut deletes the copied selection and clears it', () => {
    const { ops, clipboard } = setup(true);
    clipboard.cut();
    expect(ops.copy).toHaveBeenCalledWith([bed.id]);
    expect(useGardenStore.getState().garden.structures).toEqual([]);
    expect(useUiStore.getState().selectedIds).toEqual([]);
  });

  it('cut deletes nothing when nothing was copied', () => {
    const { clipboard } = setup(false);
    clipboard.cut();
    expect(useGardenStore.getState().garden.structures).toHaveLength(1);
    expect(useGardenStore.getState().canUndo()).toBe(false);
    expect(useUiStore.getState().selectedIds).toEqual([bed.id]);
  });
});

describe('the clipboard in the tray view', () => {
  const store = () => useGardenStore.getState();
  const ui = () => useUiStore.getState();
  const seedlings = () => store().garden.nursery.seedlings;
  /** Where the seedlings of a tray are, in order, as "row,col". */
  const cellsIn = (trayId: string) =>
    seedlings()
      .filter((s) => s.trayId === trayId)
      .map((s) => `${s.row},${s.col}`)
      .sort();
  /** That each seedling is in the cell it says, and no other cell is sown. */
  const isSound = () =>
    store().garden.nursery.trays.every((tray) => {
      const sown = tray.slots.flatMap((slot, i) =>
        slot.state === 'sown'
          ? [`${slot.seedlingId}:${Math.floor(i / tray.cols)},${i % tray.cols}`]
          : [],
      );
      const here = seedlings().filter((s) => s.trayId === tray.id);
      const said = here.map((s) => `${s.id}:${s.row},${s.col}`);
      return JSON.stringify(sown.sort()) === JSON.stringify(said.sort());
    });

  /** Two trays of 3 by 3, the first with a seedling in each of these cells. */
  function setup(cells: [number, number][], fields: Partial<Seedling> = {}) {
    let first = createTray({ rows: 3, cols: 3, cellSize: 'medium', label: 'Tray 1' });
    const second = createTray({ rows: 3, cols: 3, cellSize: 'medium', label: 'Tray 2' });
    const sown = cells.map(([row, col]) => ({
      ...createSeedling({ cultivarId: 'tomato', trayId: first.id, row, col, planEntryId: 'e1' }),
      ...fields,
    }));
    for (const { id, row, col } of sown) {
      first = setCell(first, row!, col!, { state: 'sown', seedlingId: id });
    }
    store().loadGarden({
      ...blankGarden(),
      structures: [bed],
      nursery: { trays: [first, second], seedlings: sown },
    });
    ui().setAppMode('nursery');
    ui().setCurrentTrayId(first.id);
    ui().setSelection(sown.map((s) => s.id));
    let hasBed = false;
    const ops = {
      copy: vi.fn(() => (hasBed = true)),
      paste: vi.fn(),
      isEmpty: () => !hasBed,
    };
    return { first, second, sown, ops, clipboard: createGardenClipboard(ops) };
  }

  beforeEach(() => {
    store().reset();
    ui().reset();
  });

  it('moves seedlings to the same cells of another tray, with all there is to them', () => {
    const kept = { labelOverride: 'From Ann', hardeningSince: '2027-04-27' };
    const { first, second, clipboard } = setup(
      [
        [0, 1],
        [2, 2],
      ],
      kept,
    );
    clipboard.cut();
    expect(seedlings()).toEqual([]);
    expect(ui().selectedIds).toEqual([]);
    expect(isSound()).toBe(true);
    ui().setCurrentTrayId(second.id);
    clipboard.paste();
    expect(cellsIn(first.id)).toEqual([]);
    expect(cellsIn(second.id)).toEqual(['0,1', '2,2']);
    expect(seedlings()).toMatchObject([kept, kept]);
    expect(ui().selectedIds).toEqual(seedlings().map((s) => s.id));
    expect(isSound()).toBe(true);
    store().undo();
    expect(seedlings()).toEqual([]);
    store().undo();
    expect(cellsIn(first.id)).toEqual(['0,1', '2,2']);
    expect(store().canUndo()).toBe(false);
  });

  it('copies seedlings beside themselves as they were arranged, sown anew in the same sowing', () => {
    const { first, sown, clipboard } = setup(
      [
        [0, 0],
        [1, 0],
      ],
      { labelOverride: 'From Ann', hardeningSince: '2027-04-27' },
    );
    clipboard.copy();
    clipboard.paste();
    expect(cellsIn(first.id)).toEqual(['0,0', '0,1', '1,0', '1,1']);
    const added = seedlings().slice(sown.length);
    expect(added).toMatchObject([
      { planEntryId: 'e1', labelOverride: null },
      { planEntryId: 'e1', labelOverride: null },
    ]);
    for (const s of added) expect(s).not.toHaveProperty('hardeningSince');
    clipboard.paste();
    expect(cellsIn(first.id)).toEqual(['0,0', '0,1', '0,2', '1,0', '1,1', '1,2']);
    expect(isSound()).toBe(true);
  });

  it('copies the second time, or once the cut is undone', () => {
    const { first, clipboard } = setup([[0, 0]], { labelOverride: 'From Ann' });
    const labels = () => seedlings().map((s) => s.labelOverride);
    clipboard.cut();
    clipboard.paste();
    clipboard.paste();
    expect(labels()).toEqual(['From Ann', null]);
    store().undo();
    store().undo();
    store().undo();
    clipboard.cut();
    store().undo();
    clipboard.paste();
    expect(labels()).toEqual(['From Ann', null]);
    expect(cellsIn(first.id)).toHaveLength(2);
  });

  it('fills what is left of a tray, says how many did not fit, and pastes those next', () => {
    const top: [number, number][] = [0, 1, 2].flatMap((c) =>
      [0, 1].map((r) => [r, c] as [number, number]),
    );
    const { first, second, clipboard } = setup(top);
    clipboard.copy();
    clipboard.paste();
    expect(cellsIn(first.id)).toHaveLength(9);
    expect(ui().notice?.text).toBe(
      "3 pasted in Tray 1. 3 didn't fit, and can be pasted in another tray.",
    );
    const before = seedlings();
    clipboard.paste();
    expect(seedlings()).toBe(before);
    expect(ui().notice).toMatchObject({ text: 'Tray 1 is full.', undo: null });
    ui().setCurrentTrayId(second.id);
    clipboard.paste();
    expect(cellsIn(second.id)).toHaveLength(3);
    expect(isSound()).toBe(true);
  });

  it('holds seedlings or garden objects, whichever was copied last, for its own view', () => {
    const { clipboard, ops } = setup([[0, 0]]);
    expect(clipboard.isEmpty()).toBe(true);
    ui().setAppMode('garden');
    ui().select(bed.id);
    clipboard.copy();
    expect(clipboard.isEmpty()).toBe(false);
    ui().setAppMode('nursery');
    expect(clipboard.isEmpty()).toBe(true);
    ui().setSelection(seedlings().map((s) => s.id));
    clipboard.copy();
    expect(clipboard.isEmpty()).toBe(false);
    ui().setAppMode('garden');
    expect(clipboard.isEmpty()).toBe(true);
    expect(ops.copy).toHaveBeenCalledTimes(1);
  });

  it('keeps what it holds when nothing is selected', () => {
    const { clipboard } = setup([[0, 0]]);
    clipboard.copy();
    ui().clearSelection();
    clipboard.copy();
    clipboard.cut();
    expect(clipboard.isEmpty()).toBe(false);
    expect(store().canUndo()).toBe(false);
  });
});
