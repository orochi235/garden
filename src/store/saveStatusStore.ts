import { create } from 'zustand';

/** What the browser keeps without being asked. */
export type Saved = 'garden' | 'collection' | 'plan';

/**
 * Why something isn't saved: the browser refused it, it couldn't be turned into text, or another tab
 * has saved its own since this one was refused.
 */
export type Unsaved = 'refused' | 'fault' | 'superseded';

/** A stored garden or plan that couldn't be read. */
export interface Unreadable {
  what: 'garden' | 'plan';
  /** Where it is stored. */
  key: string;
  /** What was stored there when it was reported. */
  text: string;
  /** `readable` is one that can be read by now. */
  state: 'damaged' | 'newer' | 'readable';
}

interface SaveStatusStore {
  /** What isn't saved, and whether the gardener has dismissed word of it. */
  unsaved: Partial<Record<Saved, { why: Unsaved; dismissed: boolean }>>;
  /** The ids of the plans that aren't saved. */
  unsavedPlans: string[];
  /** What was stored but couldn't be read, until dismissed. */
  unreadable: Unreadable[];
  dismissUnsaved(why: Unsaved): void;
  dismissUnreadable(key: string): void;
}

export const useSaveStatusStore = create<SaveStatusStore>((set) => ({
  unsaved: {},
  unsavedPlans: [],
  unreadable: [],
  dismissUnsaved: (why) =>
    set(({ unsaved }) => ({
      unsaved: Object.fromEntries(
        Object.entries(unsaved).map(([what, is]) => [
          what,
          is.why === why ? { why, dismissed: true } : is,
        ]),
      ),
    })),
  dismissUnreadable: (key) =>
    set(({ unreadable }) => ({ unreadable: unreadable.filter((u) => u.key !== key) })),
}));

/** Records how a save went. A failure that was dismissed stays so until a save works. */
export function reportSave(what: Saved, result: 'saved' | Unsaved): void {
  const { unsaved } = useSaveStatusStore.getState();
  if (result === (unsaved[what]?.why ?? 'saved')) return;
  const { [what]: _, ...others } = unsaved;
  useSaveStatusStore.setState({
    unsaved: result === 'saved' ? others : { ...others, [what]: { why: result, dismissed: false } },
  });
}

/** Records which plans the browser won't save. One more of them speaks up again. */
export function reportUnsavedPlans(ids: string[]): void {
  const { unsavedPlans } = useSaveStatusStore.getState();
  if (ids.some((id) => !unsavedPlans.includes(id))) reportSave('plan', 'saved');
  useSaveStatusStore.setState({ unsavedPlans: ids });
  reportSave('plan', ids.length > 0 ? 'refused' : 'saved');
}

/** Reports a stored record, in place of anything reported before under its key. */
export function reportUnreadable(item: Unreadable): void {
  const { unreadable } = useSaveStatusStore.getState();
  const known = unreadable.some((u) => u.key === item.key);
  useSaveStatusStore.setState({
    unreadable: known
      ? unreadable.map((u) => (u.key === item.key ? item : u))
      : [...unreadable, item],
  });
}

/**
 * Deletes a record at the gardener's request, and says whether it is gone. Only the text that was
 * reported is deleted, and one reported as unreadable only if `stateOf` still can't read it: another
 * tab may have stored something else there since, which is reported instead.
 */
export function removeUnreadable(
  item: Unreadable,
  stateOf: (text: string) => Unreadable['state'],
): boolean {
  try {
    const text = localStorage.getItem(item.key);
    if (text !== null) {
      const state = stateOf(text);
      if (text !== item.text || (state === 'readable' && item.state !== 'readable')) {
        reportUnreadable({ ...item, text, state });
        return false;
      }
      localStorage.removeItem(item.key);
    }
  } catch {
    return false;
  }
  useSaveStatusStore.getState().dismissUnreadable(item.key);
  return true;
}
