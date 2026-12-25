import { scrubSelection, usableGarden, useGardenStore } from '../store/gardenStore';
import { useUiStore } from '../store/uiStore';
import { followAutosave } from './file';
import { useCollectionQuestion } from './replaceGarden';

/** Keeps the open garden the one other tabs of this browser last saved. Returns what stops that. */
export function followOtherTabs(): () => void {
  const follow = () =>
    followAutosave(usableGarden, (theirs) => {
      // Asked about the garden that this one replaces.
      useCollectionQuestion.getState().asked?.answer('cancel');
      useGardenStore.getState().loadGarden(theirs);
      const { garden } = useGardenStore.getState();
      const { selectedIds, setSelection } = useUiStore.getState();
      const left = scrubSelection(selectedIds, garden);
      if (left.length < selectedIds.length) setSelection(left);
      return garden;
    });
  follow();
  window.addEventListener('storage', follow);
  // A tab the browser had put to sleep may not have heard.
  window.addEventListener('pageshow', follow);
  document.addEventListener('visibilitychange', follow);
  return () => {
    window.removeEventListener('storage', follow);
    window.removeEventListener('pageshow', follow);
    document.removeEventListener('visibilitychange', follow);
  };
}
