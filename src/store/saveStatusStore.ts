import { create } from 'zustand';

/** What the browser keeps without being asked. */
export type Saved = 'garden' | 'collection' | 'plan';

interface SaveStatusStore {
  /** What the browser last refused to save, and whether the gardener has dismissed word of it. */
  unsaved: Partial<Record<Saved, 'shown' | 'dismissed'>>;
  /** What was stored but couldn't be read, until dismissed. */
  unreadable: Exclude<Saved, 'collection'>[];
  dismissUnsaved(): void;
  dismissUnreadable(what: Exclude<Saved, 'collection'>): void;
}

export const useSaveStatusStore = create<SaveStatusStore>((set) => ({
  unsaved: {},
  unreadable: [],
  dismissUnsaved: () =>
    set(({ unsaved }) => ({
      unsaved: Object.fromEntries(Object.keys(unsaved).map((what) => [what, 'dismissed'])),
    })),
  dismissUnreadable: (what) =>
    set(({ unreadable }) => ({ unreadable: unreadable.filter((w) => w !== what) })),
}));

/** Records how a save went. A failure that was dismissed stays so until a save works. */
export function reportSave(what: Saved, saved: boolean): void {
  const { unsaved } = useSaveStatusStore.getState();
  if (saved === !unsaved[what]) return;
  const { [what]: _, ...others } = unsaved;
  useSaveStatusStore.setState({ unsaved: saved ? others : { ...others, [what]: 'shown' } });
}

export function reportUnreadable(what: Exclude<Saved, 'collection'>): void {
  const { unreadable } = useSaveStatusStore.getState();
  if (unreadable.includes(what)) return;
  useSaveStatusStore.setState({ unreadable: [...unreadable, what] });
}
