import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cultivar } from '../../model/cultivars';
import { useGardenStore } from '../../store/gardenStore';
import { useUiStore } from '../../store/uiStore';
import { CollectionList } from '../collection/CollectionList';
import { NurseryPalette } from './NurseryPalette';
import { ObjectPalette } from './ObjectPalette';
import type { PaletteEntry } from './paletteData';

// The rows draw their icons on a canvas, which jsdom has none of.
vi.mock('./PaletteItem', () => ({
  PaletteItem: () => null,
  PlantingLeafRow: ({ entry }: { entry: PaletteEntry }) => <p>{entry.name}</p>,
  PlantingParentRow: () => null,
  PlantingChildRow: ({ entry }: { entry: PaletteEntry }) => <p>{entry.name}</p>,
}));

// All that a file's custom cultivars are checked for, and a species.
const BARE = [
  { id: 'tomato.one', speciesId: 'tomato', color: '#123456' },
  { id: 'tomato.two', speciesId: 'tomato', color: '#654321' },
] as Cultivar[];

beforeEach(() => {
  localStorage.clear();
  useGardenStore.getState().reset();
  useUiStore.getState().reset();
  useGardenStore.getState().setCollection(BARE);
});

describe('custom cultivars with no name', () => {
  it.each([
    ['nursery', NurseryPalette, 'Search seedables…'],
    ['garden', ObjectPalette, 'Search objects…'],
  ])("are found in the %s palette by their species' name", async (_, Palette, placeholder) => {
    const user = userEvent.setup();
    render(<Palette onDragBegin={() => {}} />);
    const search = screen.getByPlaceholderText(placeholder);
    await user.type(search, 'toma');
    expect(screen.getAllByText('Tomato').length).toBeGreaterThan(0);
    await user.type(search, 'x');
    expect(screen.queryByText('Tomato')).toBeNull();
  });

  it("are listed in the collection editor by their species' name", () => {
    render(<CollectionList collection={BARE} onRemove={() => {}} onDropFromOther={() => {}} />);
    // The species, and the two of them.
    expect(screen.getAllByText('Tomato')).toHaveLength(3);
  });
});
