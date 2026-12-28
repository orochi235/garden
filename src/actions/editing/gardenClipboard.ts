import type { UseClipboardOpsReturn } from '@weasel-js/editing';
import { inReadingOrder, type Seedling, withoutSeedlings } from '../../model/nursery';
import { placeLabels } from '../../model/placeLabels';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import type { ActionContext } from '../types';
import { cutSelection } from './cutSelection';

const isTrayView = () => useUiStore.getState().appMode === 'nursery';

/**
 * The action dispatcher's clipboard: the kit's copy and paste for the garden, plus a cut that deletes
 * through eric's own undo, and all three for seedlings in the tray view. It holds what was copied last,
 * and only the view that came from can paste it.
 */
export function createGardenClipboard(
  ops: Pick<UseClipboardOpsReturn, 'copy' | 'paste' | 'isEmpty'>,
): ActionContext['clipboard'] {
  let seedlings: Seedling[] = [];

  /** Copies garden objects, which seedlings held until then give way to. */
  function copyObjects(ids?: string[]): boolean {
    const isAny = ids ? ops.copy(ids) : ops.copy();
    if (isAny) seedlings = [];
    return isAny;
  }

  function copySeedlings(): boolean {
    const wanted = new Set(useUiStore.getState().selectedIds);
    const { nursery } = useGardenStore.getState().garden;
    const copied = nursery.seedlings.filter((s) => s.trayId !== null && wanted.has(s.id));
    if (copied.length === 0) return false;
    seedlings = copied.sort(inReadingOrder);
    return true;
  }

  function cutSeedlings() {
    if (!copySeedlings()) return;
    const { garden, checkpoint, applyGardenPatch } = useGardenStore.getState();
    const ids = new Set(seedlings.map((s) => s.id));
    checkpoint();
    applyGardenPatch({ nursery: withoutSeedlings(garden.nursery, ids) });
    useUiStore.getState().clearSelection();
  }

  function pasteSeedlings() {
    const { currentTrayId, setSelection, setNotice } = useUiStore.getState();
    const { garden, pasteSeedlings } = useGardenStore.getState();
    const tray = placeLabels(garden).get(currentTrayId ?? '');
    if (!currentTrayId || tray === undefined) return;
    const pasted = pasteSeedlings(currentTrayId, seedlings);
    if (pasted.length === 0) {
      setNotice({ text: `${tray} is full.`, plantIds: [], undo: null });
      return;
    }
    setSelection(pasted.map((s) => s.id));
    const left = seedlings.slice(pasted.length);
    if (left.length > 0) {
      const text = `${pasted.length} pasted in ${tray}. ${left.length} didn't fit, and can be pasted in another tray.`;
      setNotice({ text, plantIds: [] });
    }
    seedlings = left.length > 0 ? left : pasted;
  }

  return {
    copy: () => void (isTrayView() ? copySeedlings() : copyObjects()),
    cut: () => (isTrayView() ? cutSeedlings() : cutSelection(copyObjects)),
    paste: () => (isTrayView() ? pasteSeedlings() : ops.paste()),
    isEmpty: () => (isTrayView() ? seedlings.length === 0 : seedlings.length > 0 || ops.isEmpty()),
  };
}
