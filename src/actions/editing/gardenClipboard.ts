import type { UseClipboardOpsReturn } from '@weasel-js/editing';
import type { GardenInsertAdapter } from '../../canvas/adapters/insert';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import type { ActionContext } from '../types';

/**
 * The action dispatcher's clipboard: the kit's copy and paste, plus a cut that
 * deletes through eric's own undo. Cut deletes only what was copied, so a
 * selection the clipboard could not take stays in the garden.
 */
export function createGardenClipboard(
  ops: UseClipboardOpsReturn,
  adapter: Pick<GardenInsertAdapter, 'removeNode'>,
): ActionContext['clipboard'] {
  return {
    copy: () => ops.copy(),
    paste: () => ops.paste(),
    isEmpty: () => ops.isEmpty(),
    cut: () => {
      const ids = useUiStore.getState().selectedIds;
      if (!ops.copy(ids)) return;
      useGardenStore.getState().checkpoint();
      for (const id of ids) adapter.removeNode(id);
      useUiStore.getState().clearSelection();
    },
  };
}
