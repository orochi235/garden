import { plantRefs } from '../../model/planLinks';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { enterNursery } from '../../utils/enterNursery';
import { zoomToTray } from './resetView';

/**
 * Selects plants in the view they are in. If any is a planting, that is the garden view, and only
 * the plantings are selected. Seedlings open the first tray that has any of them.
 */
export function showPlants(ids: string[]): void {
  const { garden } = useGardenStore.getState();
  const wanted = new Set(ids);
  const plants = plantRefs(garden).filter((p) => wanted.has(p.id));
  const plantings = plants.filter((p) => p.stage !== 'seedling');
  const ui = useUiStore.getState();
  if (plantings.length > 0) {
    ui.setLayerVisible('plantings', true);
    if (ui.appMode === 'garden') ui.setGardenViewRequest({ kind: 'reset' });
    // Before the selection, which changing the view clears.
    else ui.setAppMode('garden');
    ui.setSelection(plantings.map((p) => p.id));
    return;
  }
  const tray = garden.nursery.trays.find((t) => plants.some((p) => p.parentId === t.id));
  if (!tray) return;
  enterNursery();
  zoomToTray(tray.id);
  ui.setSelection(plants.map((p) => p.id));
}
