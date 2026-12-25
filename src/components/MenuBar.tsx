import { useEffect, useRef, useState } from 'react';
import { keepPlantedCustoms } from '../model/collection';
import { useGardenStore } from '../store/gardenStore';
import { useUiStore } from '../store/uiStore';
import { enterNursery } from '../utils/enterNursery';
import { downloadGarden, NewerGardenError, openGardenFile } from '../utils/file';
import { CustomTrayBuilder } from './CustomTrayBuilder';
import { CollectionEditor } from './collection/CollectionEditor';
import styles from './MenuBar.module.css';
import { ModeOnly } from './ModeOnly';
import { TraySwitcher } from './TraySwitcher';

export function MenuBar() {
  const garden = useGardenStore((s) => s.garden);
  const loadGarden = useGardenStore((s) => s.loadGarden);
  const reset = useGardenStore((s) => s.reset);
  const setCollection = useGardenStore((s) => s.setCollection);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const devRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!devOpen) return;
    function onPointerDown(e: PointerEvent) {
      if (!devRef.current?.contains(e.target as Node)) setDevOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setDevOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [devOpen]);
  const collectionEditorOpen = useUiStore((s) => s.collectionEditorOpen);
  const setCollectionEditorOpen = useUiStore((s) => s.setCollectionEditorOpen);
  const setPlanOpen = useUiStore((s) => s.setPlanOpen);
  const setPlantsModalOpen = useUiStore((s) => s.setPlantsModalOpen);
  const appMode = useUiStore((s) => s.appMode);
  const setAppMode = useUiStore((s) => s.setAppMode);

  function toggleNursery() {
    if (appMode === 'nursery') setAppMode('garden');
    else enterNursery();
  }

  async function handleOpen() {
    try {
      const loaded = await openGardenFile();
      const current = garden.collection ?? [];
      const incoming = loaded.collection ?? [];
      if (current.length > 0 && incoming.length !== current.length) {
        const keep = window.confirm(
          `Keep your current collection (${current.length} cultivars)? OK = keep current, Cancel = use the file's collection (${incoming.length}).`,
        );
        if (keep) loaded.collection = keepPlantedCustoms(current, loaded);
      }
      loadGarden(loaded);
      // Saved apart from the garden, too, or a reload would bring back the last garden's.
      setCollection(loaded.collection);
    } catch (error) {
      window.alert(
        error instanceof NewerGardenError
          ? error.message
          : "Couldn't open that file. It is damaged, or isn't a garden.",
      );
    }
  }
  function handleSave() {
    downloadGarden(garden);
  }
  function handleNew() {
    if (
      !window.confirm(
        'Start a new garden? The current garden is replaced and this cannot be undone.',
      )
    ) {
      return;
    }
    const current = garden.collection ?? [];
    const keep =
      current.length > 0 &&
      window.confirm(
        `Keep your current collection (${current.length} cultivars)? OK = keep it, Cancel = start with an empty collection.`,
      );
    reset();
    setCollection(keep ? current : []);
  }

  return (
    <div className={styles.menuBar}>
      <div className={styles.title}>Garden Planner</div>
      <div className={styles.menus}>
        <button
          type="button"
          onClick={toggleNursery}
          aria-label="Nursery mode"
          aria-pressed={appMode === 'nursery'}
          title={appMode === 'nursery' ? 'Back to the garden (Esc)' : 'Nursery mode'}
          className={`${styles.iconButton} ${appMode === 'nursery' ? styles.iconButtonActive : ''}`}
        >
          🌱
        </button>
        <button
          type="button"
          onClick={() => setCollectionEditorOpen(true)}
          aria-label="Collection"
          title="Collection"
          className={styles.iconButton}
        >
          📦
        </button>
        <button
          type="button"
          onClick={() => setPlanOpen(true)}
          aria-label="Season plan"
          title="Season plan"
          className={styles.iconButton}
        >
          📅
        </button>
        <button
          type="button"
          onClick={() => setPlantsModalOpen(true)}
          aria-label="Plant list"
          title="Plant list"
          className={styles.iconButton}
        >
          📋
        </button>
      </div>
      <div className={styles.spacer} />
      <ModeOnly mode="nursery">
        <TraySwitcher onOpenCustomBuilder={() => setBuilderOpen(true)} />
      </ModeOnly>
      {builderOpen && <CustomTrayBuilder onClose={() => setBuilderOpen(false)} />}
      {collectionEditorOpen && <CollectionEditor />}
      {/* Dev fixtures menu hidden — top bar was too crowded. Reachable
          via the URL `?fixture=<name>` until we move it into the dev menu. */}
      <div className={styles.spacer} />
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
      <div className={styles.menus}>
        <button type="button" onClick={handleNew} className={styles.actionButton}>
          New
        </button>
        <button type="button" onClick={handleOpen} className={styles.actionButton}>
          Load
        </button>
        <button
          type="button"
          onClick={handleSave}
          className={`${styles.actionButton} ${styles.boldButton}`}
        >
          Save
        </button>
      </div>
    </div>
  );
}
