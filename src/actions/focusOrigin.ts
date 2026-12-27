/** The control a pointer put the focus on, while it has the focus. */
let focusedByPointer: Element | null = null;
/** Whether the last thing the gardener did in this window was with a pointer. */
let usingPointer = false;
/**
 * Whether it was a pointer that left no control with the focus, if none has it. A key pressed while a
 * control has it may close the dialog that control is in. One pressed while none has it changes nothing.
 */
let nothingByPointer = false;

const isFocused = (element: Element | null) => element !== null && element !== document.body;

function onPointerDown(e: PointerEvent) {
  usingPointer = true;
  nothingByPointer = true;
  // A control that already has the focus gets no focus event.
  const { activeElement } = document;
  if (activeElement?.contains(e.target as Node)) focusedByPointer = activeElement;
}

function onKeyDown() {
  usingPointer = false;
  if (isFocused(document.activeElement)) nothingByPointer = false;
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

/**
 * Has a key that goes on from a click leave things as the click did, for when what the key does takes
 * away the control that was clicked.
 */
export function goOnFromPointer(): void {
  nothingByPointer = true;
}

/** Follows how the focus moves, for `isHereByKeyboard`. Returns the way to stop. */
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
    nothingByPointer = false;
  };
}

/**
 * Whether the gardener got to the control with the focus by keyboard, or if none has it, didn't get
 * there by pointer, as on a new page. `:focus-visible` can't tell: Chromium makes a control focused by
 * the mouse match it as soon as a key is pressed.
 */
export function isHereByKeyboard(): boolean {
  const { activeElement } = document;
  return isFocused(activeElement) ? activeElement !== focusedByPointer : !nothingByPointer;
}
