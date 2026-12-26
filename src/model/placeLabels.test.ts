import { expect, it } from 'vitest';
import { blankGarden } from '../store/gardenStore';
import { createTray } from './nursery';
import { placeLabels } from './placeLabels';
import { createStructure, createZone } from './types';

const at = { x: 0, y: 0, width: 4, length: 4 };
const pot = (label: string) => ({ ...createStructure({ type: 'pot', ...at }), label });
const zone = (label: string) => createZone({ ...at, label });
const tray = (label: string) => createTray({ rows: 1, cols: 1, cellSize: 'medium', label });

const labels = (structures = [pot('')], zones = [zone('')], trays = [tray('')]) => [
  ...placeLabels({
    ...blankGarden(),
    structures,
    zones,
    nursery: { trays, seedlings: [] },
  }).values(),
];

it('leaves a name that only one place has', () => {
  expect(labels([pot('Small Pot')], [zone('Patch')], [tray('Tray 1')])).toEqual([
    'Small Pot',
    'Patch',
    'Tray 1',
  ]);
});

it("numbers places that share a name in the garden's order, beds apart from trays", () => {
  const herbs = [pot('Herbs'), pot('Mint')];
  expect(labels(herbs, [zone('Herbs')], [tray('Herbs')])).toEqual([
    'Herbs 1',
    'Mint',
    'Herbs 2',
    'Herbs',
  ]);
});

it("doesn't give one a name that another has", () => {
  expect(labels([pot('Pot'), pot('Pot'), pot('Pot 1')], [], [])).toEqual([
    'Pot 2',
    'Pot 3',
    'Pot 1',
  ]);
});

it('numbers places with no name of their own by their kind', () => {
  expect(labels([pot(''), pot('')], [], [])).toEqual(['Pot 1', 'Pot 2']);
});

it('sets the number apart from one that the name ends in', () => {
  expect(labels([pot('Bed 2'), pot('Bed 2')], [], [])).toEqual(['Bed 2 (1)', 'Bed 2 (2)']);
});
