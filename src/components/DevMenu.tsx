import { useEffect, useRef, useState } from 'react';
import styles from './MenuBar.module.css';
import { useEscapeLayer } from './modal/Modal';

/** Links to the pages for working on the app. */
export function DevMenu() {
  const [devOpen, setDevOpen] = useState(false);
  const devRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!devOpen) return;
    function onPointerDown(e: PointerEvent) {
      if (!devRef.current?.contains(e.target as Node)) setDevOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [devOpen]);
  useEscapeLayer(() => setDevOpen(false), devOpen);

  return (
    <div ref={devRef} className={styles.devDropdown}>
      <button
        type="button"
        className={styles.devTrigger}
        aria-haspopup="menu"
        aria-expanded={devOpen}
        onClick={() => setDevOpen((v) => !v)}
      >
        <span className={styles.devLabel}>dev</span> <span aria-hidden>▾</span>
      </button>
      {devOpen && (
        <div className={styles.devMenu} role="menu">
          <a href="docs/patterns.html" target="_blank" rel="noreferrer" role="menuitem">
            Patterns
          </a>
          <a href="docs/cultivars.html" target="_blank" rel="noreferrer" role="menuitem">
            Flora
          </a>
          <a href="docs/themes.html" target="_blank" rel="noreferrer" role="menuitem">
            Themes
          </a>
          <a href="drag-lab.html" target="_blank" rel="noreferrer" role="menuitem">
            Layouts
          </a>
        </div>
      )}
    </div>
  );
}
