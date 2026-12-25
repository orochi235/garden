import { type ReactNode, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import styles from './Modal.module.css';

interface Props {
  title: string;
  onClose: () => void;
  /** Sizes the dialog box; the shell supplies everything else. */
  className?: string;
  /** Header actions rendered before the close button. */
  headerExtra?: ReactNode;
  /** Buttons along the bottom edge. */
  actions?: ReactNode;
  children: ReactNode;
}

// Open dialogs, popovers, and menus, topmost last: Escape closes only the top one.
const stack: object[] = [];

/** While `active`, calls `onClose` on an Escape that nothing above this layer has taken. */
export function useEscapeLayer(onClose: () => void, active = true) {
  const token = useRef({}).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    stack.push(token);
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented || stack[stack.length - 1] !== token) return;
      e.preventDefault();
      onCloseRef.current();
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(token), 1);
    };
  }, [token, active]);
}

/** The dialogs on the screen, topmost last. */
const useOpenModals = create<HTMLElement[]>(() => []);

/** Whether a modal is up, which takes the keyboard away from what is behind it. */
export function isModalOpen(): boolean {
  return useOpenModals.getState().length > 0;
}

/** The topmost modal's dialog, the only part of the page a screen reader can reach while it is up. */
export function useTopModal(): HTMLElement | undefined {
  return useOpenModals((open) => open[open.length - 1]);
}

export function Modal({ title, onClose, className, headerExtra, actions, children }: Props) {
  const titleId = useId();
  useEscapeLayer(onClose);
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    useOpenModals.setState((open) => [...open, element], true);
    return () => useOpenModals.setState((open) => open.filter((e) => e !== element), true);
  }, []);

  return createPortal(
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialog}
        className={`${styles.dialog} ${className ?? ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          {headerExtra}
          <CloseButton onClick={onClose} />
        </div>
        <div className={styles.body}>{children}</div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** The × that closes a dialog or popover; `className` positions it. */
export function CloseButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      className={`${styles.close} ${className ?? ''}`}
      onClick={onClick}
      aria-label="Close"
      title="Close"
    >
      ×
    </button>
  );
}

/** A small Modal whose body is a message and whose actions answer it. */
export function ConfirmDialog({
  title,
  onClose,
  className,
  actions,
  children,
}: Omit<Props, 'headerExtra'>) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      className={className ?? styles.confirm}
      actions={actions}
    >
      <div className={styles.message}>{children}</div>
    </Modal>
  );
}

export { styles as modalStyles };
