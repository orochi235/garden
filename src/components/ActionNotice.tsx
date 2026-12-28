import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isHereByKeyboard } from '../actions/focusOrigin';
import { showPlants } from '../actions/view/showPlants';
import { useGardenStore } from '../store/gardenStore';
import { useUiStore } from '../store/uiStore';
import styles from './ActionNotice.module.css';
import { isModalOpen, modalStyles } from './modal/Modal';

const SHOWN_MS = 10_000;

type ReturnFocus = RefObject<HTMLElement | null>;

/**
 * Says what was just done, with buttons to see it and to take it back. The store clears it at the
 * next change to the garden. For someone using the keyboard, it comes next after whatever has the focus.
 * `returnFocus` gets the focus if the notice goes while it has it.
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
    // Someone going about by Tab may be on the way here, so each press starts the time again.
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

  // biome-ignore lint/correctness/useExhaustiveDependencies: Tab goes once to each new notice.
  useEffect(() => {
    let from: Element | null = null;
    let isNext = true;
    const onKeyDown = (e: KeyboardEvent) => {
      const { activeElement } = document;
      if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey || isModalOpen()) return;
      const buttons = [...(box.current?.querySelectorAll('button') ?? [])];
      if (!box.current?.contains(activeElement)) {
        // After a click Tab goes between the plants in the garden.
        if (!isNext || e.shiftKey || buttons.length === 0 || !isHereByKeyboard()) return;
        isNext = false;
        from = activeElement;
        e.preventDefault();
        buttons[0].focus();
        return;
      }
      const isLeaving = activeElement === (e.shiftKey ? buttons[0] : buttons.at(-1));
      if (!isLeaving || !(from instanceof HTMLElement) || !from.isConnected) return;
      // Back there, and with Tab alone, the browser then goes on to what follows it.
      from.focus();
      if (e.shiftKey) e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [notice]);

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
      <p title={notice.text}>{notice.text}</p>
      {notice.plantIds.length > 0 && (
        <button type="button" className={`${modalStyles.button} ${styles.button}`} onClick={show}>
          Show
        </button>
      )}
      {notice.undo !== null && (
        <button type="button" className={`${modalStyles.button} ${styles.button}`} onClick={undo}>
          Undo
        </button>
      )}
    </div>
  );
}
