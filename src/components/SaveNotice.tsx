import { downloadBlob } from '@weasel-js/storage';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { planName } from '../model/planLinks';
import { usableGarden, useGardenStore } from '../store/gardenStore';
import { removeUnreadablePlan, usePlanStore } from '../store/planStore';
import {
  type Saved,
  type Unreadable,
  type Unsaved,
  useSaveStatusStore,
} from '../store/saveStatusStore';
import { autosave, canRemove, removeKeptGarden } from '../utils/file';
import { ConfirmDialog, modalStyles, useTopModal } from './modal/Modal';
import styles from './SaveNotice.module.css';

const WHATS: Saved[] = ['garden', 'collection', 'plan'];
const and = new Intl.ListFormat('en');

/** Long enough for a screen reader to start listening to an alert that was just added. */
const LISTENING_MS = 100;

/** Says when something isn't saved in the browser, or what is stored there can't be read. */
export function SaveNotice() {
  const { unsaved, unreadable, dismissUnsaved, dismissUnreadable } = useSaveStatusStore();
  // A screen reader can't leave an open dialog, so the messages go inside the top one.
  const container = useTopModal() ?? document.body;
  const [listening, setListening] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setListening(container), LISTENING_MS);
    return () => clearTimeout(timer);
  }, [container]);
  /** The record the gardener is being asked about. */
  const [removing, setRemoving] = useState<Unreadable | null>(null);
  const shown = (why: Unsaved) =>
    Object.values(unsaved).some((is) => is.why === why && !is.dismissed);

  function remove(item: Unreadable) {
    setRemoving(null);
    if (item.what === 'garden') removeKeptGarden(item, usableGarden);
    else removeUnreadablePlan(item);
    // There may be room now for what wasn't saved.
    autosave(useGardenStore.getState().garden);
  }

  return (
    <>
      {createPortal(
        <div role="alert" className={styles.notices}>
          {listening === container && (
            <>
              {shown('refused') && (
                <Notice onDismiss={() => dismissUnsaved('refused')}>
                  <Refused />
                </Notice>
              )}
              {shown('fault') && (
                <Notice onDismiss={() => dismissUnsaved('fault')}>
                  Something went wrong in Garden Planner, so your latest changes to the{' '}
                  {and.format(WHATS.filter((what) => unsaved[what]?.why === 'fault'))} aren't saved.
                  “Save” at the top may not work either. Undoing your last change may help.
                </Notice>
              )}
              {shown('superseded') && (
                <Notice onDismiss={() => dismissUnsaved('superseded')}>
                  Your collection here isn't saved, because another tab has saved a different one
                  since. To keep yours, download a file: “Save” at the top for the garden and its
                  collection.
                </Notice>
              )}
              {unreadable.map((item) => (
                <Notice
                  key={item.key}
                  onDismiss={() => dismissUnreadable(item.key)}
                  actions={
                    <>
                      <NoticeButton onClick={() => download(item)}>Download it</NoticeButton>
                      {canRemove(item) && (
                        <NoticeButton onClick={() => setRemoving(item)}>Remove it</NoticeButton>
                      )}
                    </>
                  }
                >
                  {describe(item)}
                </Notice>
              ))}
            </>
          )}
        </div>,
        container,
      )}
      {removing && (
        <ConfirmDialog
          title={removing.what === 'garden' ? 'Remove garden?' : 'Remove season plan?'}
          onClose={() => setRemoving(null)}
          actions={
            <>
              <button
                type="button"
                className={modalStyles.button}
                onClick={() => setRemoving(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`${modalStyles.button} ${modalStyles.primary}`}
                onClick={() => remove(removing)}
              >
                Remove
              </button>
            </>
          }
        >
          {theRecord(removing)}{' '}
          {removing.state === 'readable' && 'can be read, and this may be the only copy of it. It '}
          will be deleted from this browser. This can't be undone, so download it first if you may
          want it.
        </ConfirmDialog>
      )}
    </>
  );
}

/** What the browser won't save, and how to keep it. */
function Refused() {
  const { unsaved, unsavedPlans } = useSaveStatusStore();
  const plans = usePlanStore((s) => s.plans);
  const refused = (what: Saved) => unsaved[what]?.why === 'refused';
  // A plan whose deletion was refused has no name left to give, and nothing to download.
  const names = plans.filter((p) => unsavedPlans.includes(p.id)).map((p) => `“${planName(p)}”`);
  const plan = `season ${names.length > 1 ? 'plans' : 'plan'} ${and.format(names)}`.trim();
  const lost = WHATS.filter(refused).map((what) => (what === 'plan' ? plan : what));
  const downloads = [
    (refused('garden') || refused('collection')) &&
      '“Save” at the top for the garden and its collection',
    refused('plan') &&
      names.length > 0 &&
      `“Download” in the season plan for ${names.length > 1 ? 'each plan, once it is the one showing' : names[0]}`,
  ].filter(Boolean);
  return (
    <>
      Your browser won't save your latest changes to the {and.format(lost)}. Its storage is full or
      turned off.
      {downloads.length > 0 && ` To keep them, download a file: ${downloads.join(', and ')}.`}
    </>
  );
}

/** The name in a record that is at least JSON, to tell several apart. */
function nameIn({ text }: Unreadable): string | null {
  try {
    const name = JSON.parse(text)?.name;
    return typeof name === 'string' && name.trim() ? name.trim() : null;
  } catch {
    return null;
  }
}

const KINDS = { garden: 'garden', plan: 'season plan' };

function theRecord(item: Unreadable): string {
  const name = nameIn(item);
  const which = item.state === 'damaged' ? 'unreadable ' : '';
  return `The ${which}${KINDS[item.what]}${name ? ` “${name}”` : ''}`;
}

function describe(item: Unreadable): string {
  const { what, state } = item;
  const name = nameIn(item);
  const record = `A ${KINDS[what]} saved in this browser${name ? `, “${name}”,` : ''}`;
  if (state === 'readable') {
    if (what === 'plan') {
      return `${record} can be read now, so it wasn't removed. Reload the page to see it.`;
    }
    const toOpen = 'To open it, download it, then use “Load” at the top.';
    const toRemove = canRemove(item) ? ' Once you have the file, you can remove this copy.' : '';
    return `${record} can be read, but isn't the one open here. ${toOpen}${toRemove}`;
  }
  const problem =
    state === 'newer'
      ? "is from a newer version of Garden Planner, so it can't be read"
      : "couldn't be read";
  return what === 'garden'
    ? `${record} ${problem}. It is kept in this browser's storage, apart from the garden that is open.`
    : `${record} ${problem}. It isn't shown, and changes to it aren't saved. It is kept as it was.`;
}

function download(item: Unreadable): void {
  const name = nameIn(item) ?? `Unreadable ${KINDS[item.what]}`;
  downloadBlob(
    new Blob([item.text], { type: 'application/json' }),
    `${name}.${item.what === 'garden' ? 'garden' : 'plan'}`,
  );
}

function Notice({
  onDismiss,
  actions,
  children,
}: {
  onDismiss: () => void;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields.
    <div role="group" aria-labelledby={id} className={styles.notice}>
      <p id={id}>{children}</p>
      <div className={styles.buttons}>
        {actions}
        <NoticeButton onClick={onDismiss}>Dismiss</NoticeButton>
      </div>
    </div>
  );
}

function NoticeButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={modalStyles.button} onClick={onClick}>
      {children}
    </button>
  );
}
