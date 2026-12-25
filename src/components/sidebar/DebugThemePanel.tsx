import { useState } from 'react';
import { keepPlantedCustoms } from '../../model/collection';
import { useGardenStore } from '../../store/gardenStore';
import type { LabelMode } from '../../store/uiStore';
import { useUiStore } from '../../store/uiStore';
import { fetchDefaultGarden } from '../../utils/file';
import { replaceGarden, useCollectionQuestion } from '../../utils/replaceGarden';
import styles from './DebugThemePanel.module.css';
import { LayerSection } from './LayerSection';
import shared from './sidebarControls.module.css';

const LABEL_MODES: { value: LabelMode; label: string }[] = [
  { value: 'all', label: 'All layers' },
  { value: 'active-layer', label: 'Active layer' },
  { value: 'selection', label: 'Selection' },
];

export function DebugThemePanel() {
  const debugOverlappingLabels = useUiStore((s) => s.debugOverlappingLabels);
  const setDebugOverlappingLabels = useUiStore((s) => s.setDebugOverlappingLabels);
  const labelMode = useUiStore((s) => s.labelMode);
  const setLabelMode = useUiStore((s) => s.setLabelMode);
  const labelFontSize = useUiStore((s) => s.labelFontSize);
  const setLabelFontSize = useUiStore((s) => s.setLabelFontSize);
  const plantIconScale = useUiStore((s) => s.plantIconScale);
  const setPlantIconScale = useUiStore((s) => s.setPlantIconScale);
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
        ? 'Empty the collection? Custom cultivars that your plants use will stay in it.'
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
      <label className={styles.sliderLabel}>
        <span>Label font size: {labelFontSize}px</span>
        <input
          type="range"
          min={8}
          max={24}
          step={1}
          value={labelFontSize}
          onChange={(e) => setLabelFontSize(Number(e.target.value))}
          className={styles.slider}
        />
      </label>
      <label className={styles.sliderLabel}>
        <span>Plant icon size: {Math.round(plantIconScale * 100)}%</span>
        <input
          type="range"
          min={0.25}
          max={3}
          step={0.25}
          value={plantIconScale}
          onChange={(e) => setPlantIconScale(Number(e.target.value))}
          className={styles.slider}
        />
      </label>
      <hr className={shared.themeDivider} />
      <fieldset className={styles.radioGroup}>
        <legend className={shared.radioLegend}>Show labels</legend>
        {LABEL_MODES.map((m) => (
          <label key={m.value} className={styles.radioLabel}>
            <input
              type="radio"
              name="labelMode"
              checked={labelMode === m.value}
              onChange={() => setLabelMode(m.value)}
            />
            <span>{m.label}</span>
          </label>
        ))}
      </fieldset>
      <hr className={shared.themeDivider} />
      <button
        type="button"
        className={styles.resetButton}
        onClick={handleResetGarden}
        disabled={resetting}
      >
        Reset to Default Garden
      </button>
      <button type="button" className={styles.resetButton} onClick={handleResetCollection}>
        Reset Collection
      </button>
    </LayerSection>
  );
}
