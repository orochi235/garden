import { useUiStore } from '../../store/uiStore';
import type { ActionDescriptor } from '../types';

export const pasteAction: ActionDescriptor = {
  id: 'editing.paste',
  label: 'Paste',
  shortcut: { key: 'v', meta: true },
  scope: 'canvas',
  targets: ['none'],
  transient: true,
  // It adds to the garden, which the tray view doesn't show.
  canExecute: (ctx) => useUiStore.getState().appMode === 'garden' && !ctx.clipboard.isEmpty(),
  execute: (ctx) => {
    ctx.clipboard.paste();
  },
};
