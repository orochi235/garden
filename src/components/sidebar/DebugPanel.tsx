import { useState } from 'react';
import { keepPlantedCustoms } from '../../model/collection';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { fetchDefaultGarden } from '../../utils/file';
import { replaceGarden, useCollectionQuestion } from '../../utils/replaceGarden';
import styles from './DebugPanel.module.css';
import { LayerSection } from './LayerSection';
import shared from './sidebarControls.module.css';

export function DebugPanel() {
  const debugOverlappingLabels = useUiStore((s) => s.debugOverlappingLabels);
  const setDebugOverlappingLabels = useUiStore((s) => s.setDebugOverlappingLabels);
  const setCollection = useGardenStore((s) => s.setCollection);
  /** From fetching the default garden until it is open or called off. */
  const [resetting, setResetting] = useState(false);

  // The stored garden is only replaced when the new one is saved, once it is open.
  async function handleResetGarden() {
    if (!window.confirm('Replace the current garden with the default garden?')) return;
    const before = useGardenStore.getState().garden;
    setResetting(true);
    try {
      const next = await fetchDefaultGarden();
      const { asked } = useCollectionQuestion.getState();
      // The store makes a new object for every change, and only then.
      if (asked || useGardenStore.getState().garden !== before) {
        window.alert(
          "You changed something while the default garden was loading, so your garden hasn't been replaced.",
        );
        return;
      }
      await replaceGarden(next, 'default garden');
    } catch {
      window.alert("Couldn't load the default garden. Your garden hasn't changed.");
    } finally {
      setResetting(false);
    }
  }

  function handleResetCollection() {
    const kept = keepPlantedCustoms([], useGardenStore.getState().garden);
    const question =
      kept.length > 0
        ? 'Empty the collection? Custom varieties that your plants use will stay in it.'
        : 'Empty the collection?';
    if (window.confirm(question)) setCollection(kept);
  }

  return (
    <LayerSection title="Debug" defaultOpen>
      <label className={shared.surfaceToggle}>
        <input
          type="checkbox"
          checked={debugOverlappingLabels}
          onChange={(e) => setDebugOverlappingLabels(e.target.checked)}
        />
        <span>Show overlapping labels</span>
      </label>
      <hr className={shared.themeDivider} />
      <button
        type="button"
        className={styles.resetButton}
        onClick={handleResetGarden}
        disabled={resetting}
      >
        Reset to default garden
      </button>
      <button type="button" className={styles.resetButton} onClick={handleResetCollection}>
        Reset collection
      </button>
    </LayerSection>
  );
}
