import { beforeEach, describe, expect, it, vi } from 'vitest';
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
