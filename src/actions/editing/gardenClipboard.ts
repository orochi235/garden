import type { UseClipboardOpsReturn } from '@weasel-js/editing';
import type { ActionContext } from '../types';
import { cutSelection } from './cutSelection';

/**
 * The action dispatcher's clipboard: the kit's copy and paste, plus a cut that
 * deletes through eric's own undo.
 */
export function createGardenClipboard(ops: UseClipboardOpsReturn): ActionContext['clipboard'] {
  return {
    copy: () => ops.copy(),
    paste: () => ops.paste(),
    isEmpty: () => ops.isEmpty(),
    cut: () => cutSelection((ids) => ops.copy(ids)),
  };
}
