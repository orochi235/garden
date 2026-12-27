import { expect, it } from 'vitest';
import type { GroundTime } from './groundTime';
import { stackPlants } from './plantStack';
import { createPlanting, type Planting } from './types';

const time = (from: string, to: string | null): GroundTime => ({ from, to, estimated: false });
const PEAS = time('2027-03-23', '2027-06-08');
const TOMATO = time('2027-06-08', '2027-10-14');
const GARLIC = time('2027-10-14', null);
const ALL_YEAR = time('2027-01-01', null);

const at = (id: string, x = 1): Planting => ({
  ...createPlanting({ parentId: 'bed', cultivarId: 'tomato', x, y: 1 }),
  id,
});
/** The order these are drawn in, and how many lie under each. */
function stacked(...plants: [Planting, GroundTime][]) {
  const list = plants.map(([p]) => p);
  const stack = stackPlants(list, new Map(plants.map(([p, t]) => [p.id, t])));
  return {
    order: list.flatMap((p) => stack.inTurnOf(p).map(({ id }) => id)),
    depths: list.map((p) => stack.depthOf(p.id)),
  };
}

it('draws a plant over the one whose place it takes, whichever was placed first', () => {
  const [peas, tomato] = [at('peas'), at('tomato')];
  expect(stacked([peas, PEAS], [tomato, TOMATO])).toEqual({
    order: ['peas', 'tomato'],
    depths: [0, 1],
  });
  expect(stacked([tomato, TOMATO], [peas, PEAS])).toEqual({
    order: ['peas', 'tomato'],
    depths: [1, 0],
  });
});

it('draws each of several that follow each other over the last, and once', () => {
  const [garlic, tomato, peas] = [at('garlic'), at('tomato'), at('peas')];
  const other = at('other', 9);
  const { order, depths } = stacked(
    [garlic, GARLIC],
    [other, ALL_YEAR],
    [tomato, TOMATO],
    [peas, PEAS],
  );
  expect(order).toEqual(['other', 'peas', 'tomato', 'garlic']);
  expect(depths).toEqual([2, 0, 1, 0]);
});

it('leaves plants that are in the ground together, or side by side, as they are', () => {
  const [a, b, beside] = [at('a'), at('b'), at('beside', 2)];
  expect(stacked([b, TOMATO], [a, ALL_YEAR], [beside, PEAS])).toEqual({
    order: ['b', 'a', 'beside'],
    depths: [0, 0, 0],
  });
});
