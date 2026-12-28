import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { showPlants } from '../actions/view/showPlants';
import { useGardenStore } from '../store/gardenStore';
import { useUiStore } from '../store/uiStore';
import styles from './ActionNotice.module.css';
import { modalStyles } from './modal/Modal';

const SHOWN_MS = 10_000;

type ReturnFocus = RefObject<HTMLElement | null>;

/**
 * Says what was just done, with buttons to see it and to take it back. The store clears it at the
 * next change to the garden. `returnFocus` gets the focus if the notice goes while it has it.
 */
export function ActionNotice({ returnFocus }: { returnFocus: ReturnFocus }) {
  const notice = useUiStore((s) => s.notice);
  return (
    // Always on the page, as a screen reader follows only a status it already knows of.
    <div role="status" className={styles.place}>
      {notice && <Notice notice={notice} returnFocus={returnFocus} />}
    </div>
  );
}

function Notice({
  notice,
  returnFocus,
}: {
  notice: NonNullable<ReturnType<typeof useUiStore.getState>['notice']>;
  returnFocus: ReturnFocus;
}) {
  const { setNotice } = useUiStore.getState();
  const box = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const held = hovered || focused;

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new notice has its own time.
  useEffect(() => {
    if (held) return;
    const start = () => setTimeout(() => setNotice(null), SHOWN_MS);
    let timer = start();
    // It can take many presses of Tab to get here, so each starts the time again.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      clearTimeout(timer);
      timer = start();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [held, notice, setNotice]);

  useLayoutEffect(() => {
    const element = box.current;
    // This runs before the buttons leave the page.
    return () => {
      if (element?.contains(document.activeElement)) returnFocus.current?.focus();
    };
  }, [returnFocus]);

  function undo() {
    // A change since then would be what undo took back.
    if (useUiStore.getState().notice !== notice) return;
    (notice.undo ?? useGardenStore.getState().undo)();
    setNotice(null);
  }

  function show() {
    showPlants(notice.plantIds);
    setNotice(null);
  }

  return (
    <div
      ref={box}
      data-testid="notice"
      className={styles.notice}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <p>{notice.text}</p>
      {notice.plantIds.length > 0 && (
        <button type="button" className={modalStyles.button} onClick={show}>
          Show
        </button>
      )}
      {notice.undo !== null && (
        <button type="button" className={modalStyles.button} onClick={undo}>
          Undo
        </button>
      )}
    </div>
  );
}
