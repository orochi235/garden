import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useUiStore } from '../../store/uiStore';
import { createGardenClipboard } from './gardenClipboard';

function setup(copied: boolean) {
  const ops = { copy: vi.fn(() => copied), paste: vi.fn(), isEmpty: vi.fn(() => !copied) };
  const removeNode = vi.fn();
  return { ops, removeNode, clipboard: createGardenClipboard(ops, { removeNode }) };
}

describe('createGardenClipboard', () => {
  beforeEach(() => useUiStore.getState().setSelection(['a', 'b']));

  it('cut deletes the copied selection and clears it', () => {
    const { ops, removeNode, clipboard } = setup(true);
    clipboard.cut();
    expect(ops.copy).toHaveBeenCalledWith(['a', 'b']);
    expect(removeNode.mock.calls).toEqual([['a'], ['b']]);
    expect(useUiStore.getState().selectedIds).toEqual([]);
  });

  it('cut deletes nothing when nothing was copied', () => {
    const { removeNode, clipboard } = setup(false);
    clipboard.cut();
    expect(removeNode).not.toHaveBeenCalled();
    expect(useUiStore.getState().selectedIds).toEqual(['a', 'b']);
  });
});
