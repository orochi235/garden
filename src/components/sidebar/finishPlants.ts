import type { Planting } from '../../model/types';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { todayIso } from '../schedule/calendar/calendarLayout';

/** Whether a plant is in the ground, so that it can come out: a planted date can be still ahead. */
export const isIn = ({ plantedOn }: Planting, today: string) =>
  plantedOn !== undefined && plantedOn <= today;

/** Marks those of the plants that are in as out of the ground today, and says so. `name` is what they are all called, if one thing. */
export function finishPlants(ids: string[], name?: string): void {
  const today = todayIso();
  const { garden, markOut } = useGardenStore.getState();
  const wanted = new Set(ids);
  const plantIds = garden.plantings
    .filter((p) => wanted.has(p.id) && isIn(p, today))
    .map((p) => p.id);
  if (plantIds.length === 0) return;
  markOut(plantIds, today);
  const text = `${plantIds.length} finished${name ? `: ${name}` : ''}`;
  // After the change, which clears the last message.
  useUiStore.getState().setNotice({ text, plantIds });
}
