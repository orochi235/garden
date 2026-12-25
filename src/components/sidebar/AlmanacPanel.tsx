import type { Season } from '../../model/almanacFilter';
import type { CellSize } from '../../model/nursery';
import { useUiStore } from '../../store/uiStore';
import { LayerSection } from './LayerSection';
import f from './PropertiesPanel.module.css';
import shared from './sidebarControls.module.css';

const CELL_SIZES: { value: CellSize; label: string }[] = [
  { value: 'small', label: 'S' },
  { value: 'medium', label: 'M' },
  { value: 'large', label: 'L' },
];

const SEASONS: { value: Season; label: string }[] = [
  { value: 'cool', label: 'Cool' },
  { value: 'warm', label: 'Warm' },
];

export function AlmanacPanel() {
  const filters = useUiStore((s) => s.almanacFilters);
  const setFilters = useUiStore((s) => s.setAlmanacFilters);
  const reset = useUiStore((s) => s.resetAlmanacFilters);
  function toggleCellSize(size: CellSize) {
    const next = filters.cellSizes.includes(size)
      ? filters.cellSizes.filter((s) => s !== size)
      : [...filters.cellSizes, size];
    setFilters({ cellSizes: next });
  }

  function toggleSeason(season: Season) {
    const next = filters.seasons.includes(season)
      ? filters.seasons.filter((s) => s !== season)
      : [...filters.seasons, season];
    setFilters({ seasons: next });
  }

  return (
    <LayerSection title="Almanac" defaultOpen>
      <div className={f.grid}>
        <span className={f.label}>Cell size</span>
        <div className={`${f.span12} ${f.checkRow}`}>
          {CELL_SIZES.map((s) => (
            <label key={s.value} className={shared.surfaceToggle}>
              <input
                type="checkbox"
                checked={filters.cellSizes.includes(s.value)}
                onChange={() => toggleCellSize(s.value)}
              />
              <span>{s.label}</span>
            </label>
          ))}
        </div>

        <span className={f.label}>Season</span>
        <div className={`${f.span12} ${f.checkRow}`}>
          {SEASONS.map((s) => (
            <label key={s.value} className={shared.surfaceToggle}>
              <input
                type="checkbox"
                checked={filters.seasons.includes(s.value)}
                onChange={() => toggleSeason(s.value)}
              />
              <span>{s.label}</span>
            </label>
          ))}
        </div>

        <span className={f.label}>USDA zone</span>
        <input
          className={`${f.input} ${f.span12}`}
          type="number"
          min={1}
          max={13}
          step={1}
          value={filters.usdaZone ?? ''}
          placeholder="Any"
          onChange={(e) => {
            const v = e.target.value;
            setFilters({
              usdaZone: v === '' ? null : Math.max(1, Math.min(13, parseInt(v, 10) || 0)),
            });
          }}
        />

        <span className={f.label}></span>
        <button type="button" className={`${f.actionButton} ${f.span12}`} onClick={reset}>
          Reset filters
        </button>
      </div>
    </LayerSection>
  );
}
