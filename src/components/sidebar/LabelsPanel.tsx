import type { LabelMode } from '../../store/uiStore';
import { useUiStore } from '../../store/uiStore';
import styles from './LabelsPanel.module.css';
import { LayerSection } from './LayerSection';
import shared from './sidebarControls.module.css';

const LABEL_MODES: { value: LabelMode; label: string }[] = [
  { value: 'all', label: 'All layers' },
  { value: 'active-layer', label: 'Active layer' },
  { value: 'selection', label: 'Selection' },
];

/** How labels and plant icons are drawn. */
export function LabelsPanel() {
  const labelMode = useUiStore((s) => s.labelMode);
  const setLabelMode = useUiStore((s) => s.setLabelMode);
  const labelFontSize = useUiStore((s) => s.labelFontSize);
  const setLabelFontSize = useUiStore((s) => s.setLabelFontSize);
  const plantIconScale = useUiStore((s) => s.plantIconScale);
  const setPlantIconScale = useUiStore((s) => s.setPlantIconScale);

  return (
    <LayerSection title="Labels and icons">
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
    </LayerSection>
  );
}
