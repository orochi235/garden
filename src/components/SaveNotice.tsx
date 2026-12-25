import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { type Saved, useSaveStatusStore } from '../store/saveStatusStore';
import { modalStyles } from './modal/Modal';
import styles from './SaveNotice.module.css';

const NAMES: Record<Saved, string> = {
  garden: 'garden',
  collection: 'collection',
  plan: 'season plan',
};
const UNREADABLE = {
  garden:
    "The garden saved in this browser couldn't be read, so another one is open. " +
    "The unreadable one is kept in this browser's storage.",
  plan:
    "A season plan saved in this browser couldn't be read, so it isn't shown, " +
    "and changes to it aren't saved. It is kept as it was.",
};
const and = new Intl.ListFormat('en');

/** Says when the browser won't save something, or holds something that can't be read. */
export function SaveNotice() {
  const { unsaved, unreadable, dismissUnsaved, dismissUnreadable } = useSaveStatusStore();
  const lost = (Object.keys(NAMES) as Saved[]).filter((what) => unsaved[what]);
  const downloads = [
    (unsaved.garden || unsaved.collection) && '“Save” at the top for the garden and its collection',
    unsaved.plan && '“Download” in the season plan for the plan',
  ].filter(Boolean);

  // Always there, so that a screen reader is listening when a message arrives, and in the body, to
  // sit over an open dialog.
  return createPortal(
    <div role="alert" className={styles.notices}>
      {Object.values(unsaved).includes('shown') && (
        <Notice onDismiss={dismissUnsaved}>
          Your browser won't save your latest changes to the{' '}
          {and.format(lost.map((what) => NAMES[what]))}. Its storage is full or turned off. To keep
          them, download a file: {downloads.join(', and ')}.
        </Notice>
      )}
      {unreadable.map((what) => (
        <Notice key={what} onDismiss={() => dismissUnreadable(what)}>
          {UNREADABLE[what]}
        </Notice>
      ))}
    </div>,
    document.body,
  );
}

function Notice({ onDismiss, children }: { onDismiss: () => void; children: ReactNode }) {
  return (
    <div className={styles.notice}>
      <p>{children}</p>
      <button type="button" className={modalStyles.button} onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}
