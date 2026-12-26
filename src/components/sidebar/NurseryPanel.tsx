import { useMemo } from 'react';
import { plantRefs } from '../../model/planLinks';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { NextJobs } from './NextJobs';
import { SelectedPlants, usePlantsName } from './PlantPlan';
import f from './PropertiesPanel.module.css';

/** The tray view's panel: the selected seedlings, or else the current tray. */
export function NurseryPanel() {
  const garden = useGardenStore((s) => s.garden);
  const selectedIds = useUiStore((s) => s.selectedIds);
  const currentTrayId = useUiStore((s) => s.currentTrayId);
  const seedlings = useMemo(
    () => plantRefs(garden).filter((p) => p.stage === 'seedling'),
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
  const tray = garden.nursery.trays.find((t) => t.id === currentTrayId);

  return (
    <div className={f.panel}>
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
    </div>
  );
}
