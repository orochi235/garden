import type { NodeId } from '@weasel-js/core';
import { type PlantStack, stackPlants } from '../model/plantStack';
import { useGardenStore } from '../store/gardenStore';
import { type GroundView, groundView } from '../store/groundView';
import { remember } from '../utils/remember';
import { movingPlantIds } from './draggedPlants';

const stackOf = remember(
  (shown: GroundView['shown'], times: GroundView['times'], moving: string): PlantStack => {
    const scene = useGardenStore.getState().getScene();
    const isMoving = new Set(moving.split(' '));
    const place = new Map<string, number>();
    for (const bed of new Set(shown.map((p) => p.parentId))) {
      for (const id of scene.childrenOf(bed as NodeId)) place.set(id, place.size);
    }
    const inTurn = shown
      .filter((p) => !isMoving.has(p.id))
      .sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0));
    return stackPlants(inTurn, times);
  },
);

// The same plants move from one step of a drag to the next, though the list is new.
const joined = remember((ids: string[]) => ids.join(' '));

/** How the plants shown lie on each other, but for those being moved, which are drawn where they are. */
export function plantStack(): PlantStack {
  const { shown, times } = groundView();
  return stackOf(shown, times, joined(movingPlantIds()));
}
