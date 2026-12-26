/** The control a pointer put the focus on, while it has the focus. */
let focusedByPointer: Element | null = null;
/** Whether the last thing the gardener did in this window was with a pointer. */
let usingPointer = false;

function onPointerDown(e: PointerEvent) {
  usingPointer = true;
  // A control that already has the focus gets no focus event.
  const { activeElement } = document;
  if (activeElement?.contains(e.target as Node)) focusedByPointer = activeElement;
}

function onKeyDown() {
  usingPointer = false;
}

/** Coming back to the window restores the focus, which changes nothing about how it got there. */
function onFocusIn(e: FocusEvent) {
  if (e.target === focusedByPointer) return;
  focusedByPointer = usingPointer ? (e.target as Element) : null;
}

/** Tab from the address bar comes with no key press here, so leaving the window forgets the pointer. */
function onWindowBlur() {
  usingPointer = false;
}

/** Follows how the focus moves, for `isFocusedByKeyboard`. Returns the way to stop. */
export function trackFocusOrigin(): () => void {
  const capture = true;
  window.addEventListener('pointerdown', onPointerDown, capture);
  window.addEventListener('keydown', onKeyDown, capture);
  window.addEventListener('focusin', onFocusIn, capture);
  window.addEventListener('blur', onWindowBlur);
  return () => {
    window.removeEventListener('pointerdown', onPointerDown, capture);
    window.removeEventListener('keydown', onKeyDown, capture);
    window.removeEventListener('focusin', onFocusIn, capture);
    window.removeEventListener('blur', onWindowBlur);
    focusedByPointer = null;
    usingPointer = false;
  };
}

/**
 * Whether some control has the focus, and the keyboard put it there. `:focus-visible` can't tell:
 * Chromium makes a control focused by the mouse match it as soon as a key is pressed.
 */
export function isFocusedByKeyboard(): boolean {
  const { activeElement, body } = document;
  return activeElement !== null && activeElement !== body && activeElement !== focusedByPointer;
}
