import { asNodeId } from '@weasel-js/core';
import { afterEach, expect, it, vi } from 'vitest';
import { createPlanting, createStructure } from '../model/types';
import { blankGarden, useGardenStore } from '../store/gardenStore';
import { useUiStore } from '../store/uiStore';
import { movingPlantIds } from './draggedPlants';
import { plantStack } from './plantStacking';

const bed = createStructure({ type: 'raised-bed', x: 0, y: 0, width: 4, length: 4 });
const year = new Date().getFullYear();
const plant = (cultivarId: string, plantedOn: string, outOn: string) => ({
  ...createPlanting({ parentId: bed.id, cultivarId, x: 2, y: 2 }),
  plantedOn: `${year}-${plantedOn}`,
  outOn: `${year}-${outOn}`,
});
const peas = plant('peas', '03-23', '06-08');
const tomato = plant('tomato', '06-08', '10-14');

const scene = () => useGardenStore.getState().getScene();
function move(id: string, x: number) {
  const nodeId = asNodeId(id);
  scene().overrides.set(nodeId, { pose: { ...scene().get(nodeId)!.pose, x } });
  scene().overrides.commit();
}
const open = () =>
  useGardenStore
    .getState()
    .loadGarden({ ...blankGarden(), structures: [bed], plantings: [peas, tomato] });

afterEach(() => {
  vi.restoreAllMocks();
  scene().overrides.clearAll();
  useUiStore.getState().reset();
});

it('leaves out a plant that is moved from its bed, and not one that moves with it', () => {
  open();
  expect(plantStack().depthOf(tomato.id)).toBe(1);
  move(tomato.id, 3);
  expect(movingPlantIds()).toEqual([tomato.id]);
  expect(plantStack().depthOf(tomato.id)).toBe(0);
  move(bed.id, 1);
  expect(movingPlantIds()).toEqual([]);
  expect(plantStack().depthOf(tomato.id)).toBe(1);
});

it('looks for what is moving once for each step of a drag, and not for each plant drawn', () => {
  open();
  move(tomato.id, 3);
  const ids = vi.spyOn(scene().overrides, 'ids');
  for (let i = 0; i < 5; i++) plantStack();
  expect(ids).toHaveBeenCalledTimes(1);
  move(tomato.id, 2.5);
  for (let i = 0; i < 5; i++) plantStack();
  expect(ids).toHaveBeenCalledTimes(2);
});
