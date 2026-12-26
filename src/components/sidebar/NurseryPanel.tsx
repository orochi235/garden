import { useId, useMemo, useRef } from 'react';
import { plantRefs } from '../../model/planLinks';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { PlaceButton } from '../plan/PlaceDialog';
import { todayIso } from '../schedule/calendar/calendarLayout';
import { NextJobs } from './NextJobs';
import { LockedNote, SelectedPlants, usePlantsName } from './PlantPlan';
import styles from './PlantPlan.module.css';
import f from './PropertiesPanel.module.css';

/** The tray view's panel: the selected seedlings, or else the current tray. */
export function NurseryPanel() {
  const garden = useGardenStore((s) => s.garden);
  const selectedIds = useUiStore((s) => s.selectedIds);
  const currentTrayId = useUiStore((s) => s.currentTrayId);
  const seedlings = useMemo(
    () => plantRefs(garden, todayIso()).filter((p) => p.stage === 'seedling'),
    [garden],
  );
  const selected = useMemo(
    () => seedlings.filter((p) => selectedIds.includes(p.id)),
    [seedlings, selectedIds],
  );
  const inTray = useMemo(
    () => seedlings.filter((p) => p.parentId === currentTrayId),
    [seedlings, currentTrayId],
  );
  const selectedName = usePlantsName(selected);
  // Seedlings become plantings, so that layer is the one that counts.
  const locked = useUiStore((s) => s.layerLocked.plantings);
  const lockedNoteId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const toMove = selected.length > 0 ? selected : inTray;
  const tray = garden.nursery.trays.find((t) => t.id === currentTrayId);

  return (
    <div ref={panel} className={f.panel} tabIndex={-1}>
      {selected.length > 0 ? (
        <>
          <h2 className={f.name}>{selectedName}</h2>
          <SelectedPlants plants={selected} />
        </>
      ) : tray ? (
        <>
          <h2 className={f.name}>{tray.label}</h2>
          <NextJobs scope={inTray} name={tray.label} />
        </>
      ) : (
        <div className={f.title}>No tray</div>
      )}
      {/* Always here, so that its dialog outlasts the seedlings it moves. */}
      <div className={styles.section}>
        <div className={styles.actions}>
          <PlaceButton
            request={
              toMove.length > 0 ? { kind: 'plant-out', seedlingIds: toMove.map((p) => p.id) } : null
            }
            text="Plant out…"
            describedBy={locked ? lockedNoteId : undefined}
            disabled={locked}
            className={f.actionButton}
            fallback={panel}
          />
        </div>
        {locked && toMove.length > 0 && (
          <div id={lockedNoteId}>
            <LockedNote />
          </div>
        )}
      </div>
    </div>
  );
}
