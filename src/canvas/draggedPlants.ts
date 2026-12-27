import type { NodeId } from '@weasel-js/core';
import type { GroundTime } from '../model/groundTime';
import { timeOfNew } from '../store/gardenGround';
import { useGardenStore } from '../store/gardenStore';
import { groundView } from '../store/groundView';
import { linkFor } from '../store/planTargets';
import { useUiStore } from '../store/uiStore';
import { plantingWorldPose } from '../utils/plantingPose';
import { remember } from '../utils/remember';
import { GARDEN_PALETTE_DRAG_KIND, type GardenPalettePutative } from './drag/gardenPaletteDrag';

/** A plant being dragged, where it is over a bed, in the bed's own coordinates. */
export interface DraggedPlant {
  /** Of a plant that is in the garden already. */
  id?: string;
  parentId: string;
  cultivarId: string;
  x: number;
  y: number;
  time: GroundTime;
}

/** The canvas shows what a gesture moves at a pose of its own until it is dropped. */
const poseOf = (id: string) =>
  useGardenStore
    .getState()
    .getScene()
    .overrides.read(id as NodeId)?.pose;

type GardenScene = ReturnType<ReturnType<typeof useGardenStore.getState>['getScene']>;

const movingIn = remember((scene: GardenScene, _generation: number): string[] =>
  scene.overrides.ids().filter((id) => {
    const node = poseOf(id) && scene.get(id);
    return node?.data.kind === 'planting' && !(node.parent && poseOf(node.parent));
  }),
);

/**
 * The plants in the garden that are being moved, and not with their bed. Each plant drawn asks, so
 * this looks once for each step of the drag.
 */
export function movingPlantIds(): string[] {
  const scene = useGardenStore.getState().getScene();
  return movingIn(scene, scene.overrides.getGeneration());
}

function fromPalette(): DraggedPlant | undefined {
  const { dragPreview } = useUiStore.getState();
  if (dragPreview?.kind !== GARDEN_PALETTE_DRAG_KIND) return undefined;
  const { cultivarId, parentId, planEntryId, x, y } = dragPreview.putative as GardenPalettePutative;
  const { garden } = useGardenStore.getState();
  const parent = [...garden.structures, ...garden.zones].find((bed) => bed.id === parentId);
  if (!parent) return undefined;
  const link = linkFor(cultivarId, { inTray: false, planEntryId });
  const time = timeOfNew(garden, { cultivarId, planEntryId: link });
  return { parentId, cultivarId, x: x - parent.x, y: y - parent.y, time };
}

/** The plants being dragged over beds, from the palette or from their places. */
export function draggedPlants(): DraggedPlant[] {
  const { garden } = useGardenStore.getState();
  const { times } = groundView();
  const moving = new Set(movingPlantIds());
  const dragged = moving.size === 0 ? [] : garden.plantings.filter((p) => moving.has(p.id));
  const moved = dragged.flatMap(({ id, parentId, cultivarId }) => {
    const { x, y } = plantingWorldPose(garden, { parentId, ...poseOf(id)! });
    const over = [...garden.structures.filter((s) => s.container), ...garden.zones].find(
      (bed) => x >= bed.x && x <= bed.x + bed.width && y >= bed.y && y <= bed.y + bed.length,
    );
    const time = times.get(id)!;
    return over ? [{ id, parentId: over.id, cultivarId, x: x - over.x, y: y - over.y, time }] : [];
  });
  const added = fromPalette();
  return added ? [...moved, added] : moved;
}
