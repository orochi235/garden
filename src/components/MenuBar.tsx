import { useState } from 'react';
import { debugToolsShown } from '../canvas/debug';
import { defaultGarden, useGardenStore } from '../store/gardenStore';
import { useUiStore } from '../store/uiStore';
import { enterNursery } from '../utils/enterNursery';
import { downloadGarden, NewerGardenError, openGardenFile } from '../utils/file';
import { replaceGarden } from '../utils/replaceGarden';
import { CustomTrayBuilder } from './CustomTrayBuilder';
import { CollectionEditor } from './collection/CollectionEditor';
import { DevMenu } from './DevMenu';
import styles from './MenuBar.module.css';
import { ModeOnly } from './ModeOnly';
import { TraySwitcher } from './TraySwitcher';

export function MenuBar() {
  const garden = useGardenStore((s) => s.garden);
  const [builderOpen, setBuilderOpen] = useState(false);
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
      await replaceGarden(await openGardenFile(), 'file');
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
    replaceGarden(defaultGarden(), 'new garden');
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
      <div className={styles.spacer} />
      {debugToolsShown() && <DevMenu />}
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
