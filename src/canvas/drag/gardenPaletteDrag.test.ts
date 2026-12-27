import { EMPTY_CLIMATE } from '@eric/planner';
import { expect, it } from 'vitest';
import { pairsInOnePlace } from '../../model/bedSpace';
import { createPlanting, createStructure } from '../../model/types';
import { blankGarden, useGardenStore } from '../../store/gardenStore';
import { usePlanStore } from '../../store/planStore';
import { withKnownEndings } from '../../testing/knownEndings';
import { createGardenPaletteDrag } from './gardenPaletteDrag';

withKnownEndings();

it('shows a plant dragged over a pot in its middle, if what stands there is finished by then', () => {
  localStorage.clear();
  usePlanStore.setState({ plans: [], currentPlanId: null });
  usePlanStore.getState().addPlan({
    id: 'plan',
    version: 1,
    name: '2027 plan',
    year: 2027,
    orderLeadWeeks: 3,
    climate: { ...EMPTY_CLIMATE, lastFrost: '04-20', firstFrost: '10-14', zone: '6b' },
    entries: [{ id: 'tomato', cultivarId: 'tomato', cropId: 'tomato' }],
  });
  const pot = createStructure({ type: 'pot', x: 10, y: 10, width: 2, length: 2 });
  const kale = createPlanting({ parentId: pot.id, cultivarId: 'kale', x: 1, y: 1 });
  const drag = createGardenPaletteDrag({ getEntry: () => null });
  const over = (outOn?: string) => {
    useGardenStore.getState().loadGarden({
      ...blankGarden(),
      structures: [pot],
      plantings: [{ ...kale, plantedOn: '2026-09-01', outOn }],
    });
    const put = drag.compute({ cultivarId: 'tomato', world: { x: 10.2, y: 10.2 }, shift: false });
    return [put?.x, put?.y];
  };
  expect(over('2027-04-01')).toEqual([11, 11]);
  expect(over()).not.toEqual([11, 11]);
});

it.each([
  ['clear of what stands under the pointer', { x: 12, y: 12 }],
  ['inside the walls', { x: 10.1, y: 13.9 }],
])('shows a plant where it will land, %s', (_, world) => {
  const bed = createStructure({ type: 'raised-bed', x: 10, y: 10, width: 4, length: 4 });
  const there = createPlanting({ parentId: bed.id, cultivarId: 'tomato', x: 2, y: 2 });
  useGardenStore.getState().loadGarden({ ...blankGarden(), structures: [bed], plantings: [there] });
  const drag = createGardenPaletteDrag({ getEntry: () => null });
  const put = drag.compute({ cultivarId: 'tomato', world, shift: false })!;
  drag.commit(put);
  const { plantings } = useGardenStore.getState().garden;
  expect(plantings).toHaveLength(2);
  expect(plantings[1].x + bed.x).toBeCloseTo(put.x);
  expect(plantings[1].y + bed.y).toBeCloseTo(put.y);
  expect(pairsInOnePlace(plantings)).toEqual([]);
});
