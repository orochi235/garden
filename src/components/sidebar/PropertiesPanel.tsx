import { useId, useMemo, useRef } from 'react';
import { notePlanted } from '../../actions/view/noteHidden';
import { readyToPlant } from '../../model/bedClashes';
import { getCultivar } from '../../model/cultivars';
import type { Layout, LayoutType } from '../../model/layout';
import { plantRefs } from '../../model/planLinks';
import type { FillType } from '../../model/types';
import { FILL_COLORS, structureTypeLabel } from '../../model/types';
import { useGardenStore } from '../../store/gardenStore';
import { useGroundView } from '../../store/groundView';
import { useCurrentPlan } from '../../store/planStore';
import { useUiStore } from '../../store/uiStore';
import { displayToFeet, feetToDisplay, unitLabel } from '../../utils/units';
import { todayIso } from '../schedule/calendar/calendarLayout';
import { BedNotes } from './BedNotes';
import { ColorField, NumberField, TextField } from './EditField';
import { NextJobs } from './NextJobs';
import { LockedNote, SelectedPlants, usePlantsName } from './PlantPlan';
import f from './PropertiesPanel.module.css';
import { SelectionPanel } from './SelectionPanel';

const FILL_TYPES: FillType[] = ['soil', 'sand', 'rocks', 'peat', 'potting-mix'];

const FILL_LABELS: Record<FillType, string> = {
  soil: 'Soil',
  sand: 'Sand',
  rocks: 'Rocks',
  peat: 'Peat',
  'potting-mix': 'Potting mix',
};

export function PropertiesPanel() {
  const garden = useGardenStore((s) => s.garden);
  const updateStructure = useGardenStore((s) => s.commitStructureUpdate);
  const updateZone = useGardenStore((s) => s.commitZoneUpdate);
  const updatePlanting = useGardenStore((s) => s.commitPlantingUpdate);
  const selectedIds = useUiStore((s) => s.selectedIds);
  const unit = garden.displayUnit;
  const panel = useRef<HTMLDivElement>(null);
  const plantsLocked = useUiStore((s) => s.layerLocked.plantings);
  const { isShown, times } = useGroundView();
  const plan = useCurrentPlan();
  const today = todayIso();
  const plants = useMemo(() => plantRefs(garden, today), [garden, today]);
  /** The selected plant, or the plants in the selected bed. */
  const covered = useMemo(
    () => plants.filter((p) => selectedIds.includes(p.id) || selectedIds.includes(p.parentId)),
    [plants, selectedIds],
  );
  const coveredName = usePlantsName(covered);
  const cellSizeId = useId();

  if (selectedIds.length === 0) {
    return (
      <div className={f.panel}>
        <h2 className={f.name}>{garden.name}</h2>
        <NextJobs scope={plants} name={garden.name} />
      </div>
    );
  }

  if (selectedIds.length > 1) {
    return <SelectionPanel />;
  }

  const selectedId = selectedIds[0];
  const structure = garden.structures.find((s) => s.id === selectedId);
  const zone = !structure ? garden.zones.find((z) => z.id === selectedId) : undefined;
  const planting =
    !structure && !zone ? garden.plantings.find((p) => p.id === selectedId) : undefined;
  const obj = structure ?? zone;

  if (planting) {
    const cultivar = getCultivar(planting.cultivarId);
    const parent =
      garden.structures.find((s) => s.id === planting.parentId) ??
      garden.zones.find((z) => z.id === planting.parentId);
    return (
      <div className={f.panel}>
        <h2 className={f.name}>{coveredName}</h2>
        <SelectedPlants plants={covered} />
        <div key={selectedId} className={f.grid}>
          <span className={f.label}>Species</span>
          <div className={f.span12}>
            <span className={f.readOnly}>{cultivar?.name ?? planting.cultivarId}</span>
            {cultivar?.taxonomicName && (
              <div
                className={f.readOnly}
                style={{ fontStyle: 'italic', fontSize: '0.9em', opacity: 0.7 }}
              >
                {cultivar.taxonomicName}
              </div>
            )}
          </div>

          {cultivar?.variety && (
            <>
              <span className={f.label}>Variety</span>
              <span className={`${f.readOnly} ${f.span12}`}>{cultivar.variety}</span>
            </>
          )}

          <span className={f.label}>Label</span>
          <TextField
            className={`${f.input} ${f.span12}`}
            aria-label="Label"
            value={planting.label}
            onEdit={(label) => updatePlanting(selectedId, { label })}
          />

          <span className={f.label}>Position ({unitLabel(unit)})</span>
          <span className={`${f.miniLabel} ${f.span2}`}>X</span>
          <NumberField
            aria-label="X"
            className={`${f.input} ${f.span4}`}
            step="0.1"
            value={feetToDisplay(planting.x, unit)}
            onEdit={(x) => updatePlanting(selectedId, { x: displayToFeet(x, unit) })}
          />
          <span className={`${f.miniLabel} ${f.span2}`}>Y</span>
          <NumberField
            aria-label="Y"
            className={`${f.input} ${f.span4}`}
            step="0.1"
            value={feetToDisplay(planting.y, unit)}
            onEdit={(y) => updatePlanting(selectedId, { y: displayToFeet(y, unit) })}
          />

          {cultivar && (
            <>
              <span className={f.label}>Footprint</span>
              <span className={`${f.readOnly} ${f.span12}`}>
                {feetToDisplay(cultivar.footprintFt, unit).toFixed(1)} {unit}
              </span>

              <span className={f.label}>Spacing</span>
              <span className={`${f.readOnly} ${f.span12}`}>
                {feetToDisplay(cultivar.spacingFt, unit).toFixed(1)} {unit}
              </span>
            </>
          )}

          {parent && (
            <>
              <span className={f.label}>Container</span>
              <span className={`${f.readOnly} ${f.span12}`}>
                {parent.label || ('type' in parent ? structureTypeLabel(parent.type) : 'Zone')}
              </span>
            </>
          )}

          <span className={f.label}></span>
          <button
            type="button"
            className={`${f.actionButton} ${f.dangerButton} ${f.span12}`}
            onClick={() => {
              useGardenStore.getState().removePlanting(selectedId);
              useUiStore.getState().clearSelection();
            }}
          >
            Delete
          </button>
        </div>
      </div>
    );
  }

  if (!obj) {
    return (
      <div className={f.panel}>
        <div className={f.title}>Properties</div>
        <div className={f.grid}>
          <span className={f.label}>No object</span>
        </div>
      </div>
    );
  }

  function updateObj(updates: Record<string, unknown>) {
    if (structure) updateStructure(selectedId, updates as Parameters<typeof updateStructure>[1]);
    else if (zone) updateZone(selectedId, updates as Parameters<typeof updateZone>[1]);
  }

  const name = obj.label || (structure ? structureTypeLabel(structure.type) : 'Zone');
  const ready = readyToPlant(selectedId, garden, times, plan, today).filter(isShown);

  return (
    <div ref={panel} className={f.panel} tabIndex={-1}>
      <h2 className={f.name}>{name}</h2>
      {(zone || structure?.container || covered.length > 0) && (
        <NextJobs scope={covered} name={name} />
      )}
      {ready.length > 0 && (
        <div className={f.markAll}>
          <button
            type="button"
            className={f.actionButton}
            disabled={plantsLocked}
            onClick={() => {
              // The button may be about to go.
              panel.current?.focus();
              useGardenStore.getState().markPlanted(ready, today);
              // After the change, which clears the last message.
              notePlanted(ready);
            }}
          >
            Mark {ready.length} as planted
          </button>
          {plantsLocked && <LockedNote />}
        </div>
      )}
      <BedNotes
        parentId={selectedId}
        plants={covered}
        explainLock={ready.length === 0}
        onDone={() => panel.current?.focus()}
        // The panel itself goes, as other things are selected, and the sidebar stays.
        onLeave={() =>
          panel.current?.parentElement?.closest<HTMLElement>('[tabindex="-1"]')?.focus()
        }
      />
      <div key={selectedId} className={f.grid}>
        <span className={f.label}>Label</span>
        <TextField
          className={`${f.input} ${f.span12}`}
          aria-label="Label"
          value={obj.label}
          onEdit={(label) => updateObj({ label })}
        />

        <span className={f.label}>Position ({unitLabel(unit)})</span>
        <span className={`${f.miniLabel} ${f.span2}`}>X</span>
        <NumberField
          aria-label="X"
          className={`${f.input} ${f.span4}`}
          step="0.1"
          value={feetToDisplay(obj.x, unit)}
          onEdit={(x) => updateObj({ x: displayToFeet(x, unit) })}
        />
        <span className={`${f.miniLabel} ${f.span2}`}>Y</span>
        <NumberField
          aria-label="Y"
          className={`${f.input} ${f.span4}`}
          step="0.1"
          value={feetToDisplay(obj.y, unit)}
          onEdit={(y) => updateObj({ y: displayToFeet(y, unit) })}
        />

        <span className={f.label}>Size ({unitLabel(unit)})</span>
        <span className={`${f.miniLabel} ${f.span2}`}>W</span>
        <NumberField
          aria-label="Width"
          className={`${f.input} ${f.span4}`}
          step="0.1"
          min={0.1}
          value={feetToDisplay(obj.width, unit)}
          onEdit={(width) => updateObj({ width: displayToFeet(width, unit) })}
        />
        <span className={`${f.miniLabel} ${f.span2}`}>H</span>
        <NumberField
          aria-label="Height"
          className={`${f.input} ${f.span4}`}
          step="0.1"
          min={0.1}
          value={feetToDisplay(obj.length, unit)}
          onEdit={(length) => updateObj({ length: displayToFeet(length, unit) })}
        />

        <span className={f.label}>Color</span>
        <ColorField
          className={f.colorInput}
          aria-label="Color"
          value={obj.color.slice(0, 7)}
          onEdit={(color) => updateObj({ color })}
        />

        {structure && (
          <>
            <span className={f.label}>Type</span>
            <span className={`${f.readOnly} ${f.span12}`}>
              {structureTypeLabel(structure.type)}
            </span>
          </>
        )}

        {structure?.container && (
          <>
            <span className={f.label}>Fill</span>
            <div className={f.span12} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 2,
                  background: structure.fill ? FILL_COLORS[structure.fill] : 'transparent',
                  border: '1px solid rgba(255,255,255,0.2)',
                  flexShrink: 0,
                }}
              />
              <select
                className={f.select}
                style={{ flex: 1 }}
                value={structure.fill ?? 'soil'}
                onChange={(e) => updateObj({ fill: e.target.value as FillType })}
              >
                {FILL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {FILL_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <span className={f.label}></span>
            <label
              className={f.span12}
              style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
            >
              <input
                type="checkbox"
                checked={structure.clipChildren !== false}
                onChange={(e) => updateObj({ clipChildren: e.target.checked })}
              />
              <span>Clip plants to container</span>
            </label>
          </>
        )}

        {((structure && (structure.container || structure.surface)) || zone) && (
          <>
            {/* Layout */}
            <span className={f.label}>Layout</span>
            <select
              className={`${f.select} ${f.span12}`}
              value={obj.layout?.type ?? 'none'}
              onChange={(e) => {
                const t = e.target.value as LayoutType | 'none';
                if (t === 'none') {
                  updateObj({ layout: null });
                  return;
                }
                const next: Layout =
                  t === 'single'
                    ? { type: 'single' }
                    : t === 'grid'
                      ? { type: 'grid', cellSizeFt: 0.25 }
                      : { type: 'snap-points', points: [] };
                updateObj({ layout: next });
              }}
            >
              <option value="none">None</option>
              <option value="single">Single</option>
              <option value="grid">Grid</option>
              <option value="snap-points">Snap points</option>
            </select>

            {obj.layout?.type === 'grid' && (
              <label className={f.fullRow} htmlFor={cellSizeId}>
                <span className={f.label}>Cell size (ft)</span>
                <NumberField
                  id={cellSizeId}
                  className={f.input}
                  min={0.25}
                  step={0.25}
                  value={obj.layout.cellSizeFt}
                  onEdit={(cellSizeFt) => updateObj({ layout: { type: 'grid', cellSizeFt } })}
                />
              </label>
            )}
          </>
        )}

        <span className={f.label}></span>
        <button
          type="button"
          className={`${f.actionButton} ${f.dangerButton} ${f.span12}`}
          onClick={() => {
            if (structure) useGardenStore.getState().removeStructure(selectedId);
            else useGardenStore.getState().removeZone(selectedId);
            useUiStore.getState().clearSelection();
          }}
        >
          Delete
        </button>
      </div>
    </div>
  );
}
