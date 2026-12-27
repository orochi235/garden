import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { todayIso } from '../schedule/calendar/calendarLayout';

/** Marks plants as out of the ground today, and says so. `name` is what they are all called, if one thing. */
export function finishPlants(plantIds: string[], name?: string): void {
  useGardenStore.getState().markOut(plantIds, todayIso());
  const text = `${plantIds.length} finished${name ? `: ${name}` : ''}`;
  // After the change, which clears the last message.
  useUiStore.getState().setNotice({ text, plantIds });
}
