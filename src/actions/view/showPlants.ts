import { todayIso } from '../../components/schedule/calendar/calendarLayout';
import { plantRefs } from '../../model/planLinks';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { enterNursery } from '../../utils/enterNursery';
import { zoomToTray } from './resetView';

/**
 * Selects plants in the view they are in. If any is a planting, that is the garden view, and only
 * the plantings are selected. Seedlings open the first tray that has any of them, and only those in
 * it are selected. `refit` brings the whole garden or tray into sight.
 */
export function showPlants(ids: string[], { refit = true } = {}): void {
  const { garden } = useGardenStore.getState();
  const wanted = new Set(ids);
  const plants = plantRefs(garden, todayIso()).filter((p) => wanted.has(p.id));
  const plantings = plants.filter((p) => p.stage !== 'seedling');
  const ui = useUiStore.getState();
  if (plantings.length > 0) {
    ui.setLayerVisible('plantings', true);
    if (ui.appMode === 'garden' && refit) ui.setGardenViewRequest({ kind: 'reset' });
    // Before the selection, which changing the view clears.
    ui.setAppMode('garden');
    ui.setSelection(plantings.map((p) => p.id));
    return;
  }
  const tray = garden.nursery.trays.find((t) => plants.some((p) => p.parentId === t.id));
  if (!tray) {
    // An old file can have seedlings in no tray, which only the plant list shows.
    const loose = garden.nursery.seedlings.filter((s) => wanted.has(s.id));
    if (loose.length > 0) ui.setSelection(loose.map((s) => s.id));
    return;
  }
  enterNursery();
  if (refit) zoomToTray(tray.id);
  else ui.setCurrentTrayId(tray.id);
  ui.setSelection(plants.filter((p) => p.parentId === tray.id).map((p) => p.id));
}
