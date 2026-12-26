import { useEffect } from 'react';
import { isModalOpen } from '../components/modal/Modal';
import { useGardenStore } from '../store/gardenStore';
import { deriveKeyboardTarget, resolveAction } from './dispatch';
import { trackFocusOrigin } from './focusOrigin';
import { allActions } from './registry';
import { getActiveScopePath } from './scopes';
import type { ActionContext } from './types';

export function useKeyboardActionDispatch(ctx: ActionContext) {
  useEffect(trackFocusOrigin, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // Behind a modal, keys belong to it: Tab moves focus, and Cmd+Z undoes typing.
      if (e.defaultPrevented || isModalOpen()) return;
      const activePath = getActiveScopePath();
      const action = resolveAction(e, activePath, allActions, ctx);
      if (!action) return;

      if (!action.allowDefault) e.preventDefault();

      if (!action.transient) {
        useGardenStore.getState().checkpoint();
      }

      const target = deriveKeyboardTarget(action);
      action.execute({ ...ctx, target });
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [ctx]);
}
