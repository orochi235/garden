import { useEffect, useRef } from 'react';
import { useCollectionQuestion } from '../../utils/replaceGarden';
import { ConfirmDialog, modalStyles } from '../modal/Modal';

/** Asks which collection to keep when another garden replaces the open one. */
export function KeepCollectionDialog() {
  const asked = useCollectionQuestion((s) => s.asked);
  return asked && <Question {...asked} />;
}

const cultivars = (count: number) => `${count} cultivar${count === 1 ? '' : 's'}`;

type Asked = NonNullable<ReturnType<typeof useCollectionQuestion.getState>['asked']>;

function Question({ source, yours, theirs, lost, answer }: Asked) {
  // Starts on the choice that changes nothing, and goes back to where it was.
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const last = document.activeElement;
    cancel.current?.focus();
    return () => {
      if (last instanceof HTMLElement) last.focus();
    };
  }, []);

  return (
    <ConfirmDialog
      title="Keep your current collection?"
      onClose={() => answer('cancel')}
      className={modalStyles.wide}
      actions={
        <>
          <button
            ref={cancel}
            type="button"
            className={modalStyles.button}
            onClick={() => answer('cancel')}
          >
            Cancel
          </button>
          <button type="button" className={modalStyles.button} onClick={() => answer('use theirs')}>
            {source === 'new garden'
              ? 'Start with an empty collection'
              : `Use the ${source}'s collection`}
          </button>
          <button
            type="button"
            className={`${modalStyles.button} ${modalStyles.primary}`}
            onClick={() => answer('keep')}
          >
            Keep my collection
          </button>
        </>
      }
    >
      <p>
        Your collection has {cultivars(yours)}.
        {source !== 'new garden' && ` The ${source}'s has ${theirs}.`} If you don't keep yours, it
        is replaced, and this can't be undone.
      </p>
      {lost.length > 0 && (
        <p>
          Plants in the {source} need its version of these, which replaces yours even if you keep
          your collection: {lost.join(', ')}.
        </p>
      )}
      <p>Cancel leaves your garden and collection as they are.</p>
    </ConfirmDialog>
  );
}
