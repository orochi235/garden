import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Cultivar, getBuiltinCultivar, getCultivar } from '../model/cultivars';
import { createTray } from '../model/nursery';
import { getSeedlingWarnings } from '../model/seedlingWarnings';
import { createStructure, type Garden } from '../model/types';
import { deserializeGarden, serializeGarden } from '../utils/file';
import { blankGarden, useGardenStore } from './gardenStore';
import { useUiStore } from './uiStore';

const MINE: Cultivar = {
  ...getBuiltinCultivar('tomato.roma')!,
  id: 'tomato.mine',
  name: 'Mine',
  color: '#123456',
  footprintFt: 1.75,
  spacingFt: 2.5,
};
const store = () => useGardenStore.getState();

function gardenWith(custom: Cultivar): Garden {
  const bed = createStructure({ type: 'raised-bed', x: 1, y: 1, width: 6, length: 6 });
  return {
    ...blankGarden(),
    structures: [bed],
    plantings: [
      {
        id: 'p1',
        parentId: bed.id,
        cultivarId: custom.id,
        x: 2,
        y: 2,
        label: 'My plant',
        icon: null,
      },
    ],
    collection: [custom],
  };
}

/** The footprint the canvas lays the plant out with. */
const drawnWidth = (id = 'p1') =>
  [...store().getScene().nodes.values()].find((n) => String(n.id) === id)?.pose.width;

beforeEach(() => {
  localStorage.clear();
  store().reset();
  useUiStore.getState().reset();
});

describe("a garden's custom cultivars", () => {
  it('are known, at their own size, once the garden is open', () => {
    store().loadGarden(gardenWith(MINE));
    expect(getCultivar('tomato.mine')?.color).toBe('#123456');
    expect(drawnWidth()).toBe(1.75);
  });

  it('do not leak into the next garden, opened or new', () => {
    store().loadGarden(gardenWith(MINE));
    store().loadGarden(blankGarden());
    expect(getCultivar('tomato.mine')).toBeUndefined();

    store().loadGarden(gardenWith(MINE));
    store().reset();
    expect(getCultivar('tomato.mine')).toBeUndefined();
  });

  it("give way to the next garden's cultivar of the same id", () => {
    store().loadGarden(gardenWith(MINE));
    store().loadGarden(gardenWith({ ...MINE, footprintFt: 0.75, color: '#654321' }));
    expect(getCultivar('tomato.mine')?.color).toBe('#654321');
    expect(drawnWidth()).toBe(0.75);
  });

  it('come through a save and a reopen whole, and still tell from built-in ones', () => {
    const roma = getBuiltinCultivar('tomato.roma')!;
    const garden = gardenWith(MINE);
    store().loadGarden({ ...garden, collection: [roma, MINE] });
    const file = serializeGarden(store().garden);
    expect(JSON.parse(file).collection).toEqual([
      { id: 'tomato.roma' },
      JSON.parse(JSON.stringify(MINE)),
    ]);

    store().loadGarden(blankGarden());
    store().loadGarden(deserializeGarden(file));
    expect(store().garden.collection).toEqual([roma, JSON.parse(JSON.stringify(MINE))]);
    expect(store().garden.plantings).toEqual(garden.plantings);
    expect(serializeGarden(store().garden)).toBe(file);
  });

  it('stay, with the rest of the garden, when another garden fails part way in', () => {
    store().loadGarden({ ...gardenWith(MINE), name: 'Mine' });
    store().updateGarden({ name: 'Still mine' });
    const before = serializeGarden(store().garden);
    vi.spyOn(store().getScene(), 'loadState').mockImplementationOnce(() => {
      throw new Error('no');
    });
    const yours = { ...MINE, id: 'tomato.yours' };
    expect(() => store().loadGarden({ ...gardenWith(yours), name: 'Yours' })).toThrow('no');
    expect(serializeGarden(store().garden)).toBe(before);
    expect(getCultivar('tomato.yours')).toBeUndefined();
    expect(getCultivar('tomato.mine')?.name).toBe('Mine');
    // What the next edit would save, and what undo would bring back.
    store().updateGarden({ name: 'Edited' });
    expect(store().garden.collection.map((c) => c.id)).toEqual(['tomato.mine']);
    store().undo();
    store().undo();
    expect(store().garden.name).toBe('Mine');
  });

  it('survive undo and redo', () => {
    store().loadGarden(gardenWith(MINE));
    const before = serializeGarden(store().garden);
    store().removePlanting('p1');
    store().undo();
    expect(serializeGarden(store().garden)).toBe(before);
    expect(getCultivar('tomato.mine')?.name).toBe('Mine');
    expect(drawnWidth()).toBe(1.75);
    store().redo();
    expect(store().garden.plantings).toEqual([]);
    expect(getCultivar('tomato.mine')?.name).toBe('Mine');
  });

  it('stay as they are now through undo and redo, like the rest of the collection', () => {
    const roma = getBuiltinCultivar('tomato.roma')!;
    const ids = () => store().garden.collection.map((c) => c.id);
    store().loadGarden(gardenWith(MINE));
    store().updateGarden({ name: 'Renamed' });
    const edited = { ...MINE, color: '#654321' };
    store().setCollection([edited, roma]);
    store().undo();
    expect(store().garden.collection).toEqual([edited, roma]);
    expect(getCultivar('tomato.mine')?.color).toBe('#654321');
    store().redo();
    expect(store().garden.collection).toEqual([edited, roma]);

    // Removed since, with the plant that used it: undo brings back both, and nothing else.
    store().setCollection([edited, roma]);
    store().removePlanting('p1');
    store().setCollection([]);
    store().undo();
    expect(ids()).toEqual(['tomato.mine']);
    expect(drawnWidth()).toBe(1.75);
  });

  it('come back with a seedling that uses them', () => {
    const tray = createTray({ rows: 1, cols: 1, cellSize: 'medium', label: 'Tray 1' });
    store().addTray(tray);
    store().setCollection([MINE]);
    store().sowCell(tray.id, 0, 0, MINE.id);
    store().clearCell(tray.id, 0, 0);
    store().setCollection([]);
    store().undo();
    expect(store().garden.collection).toEqual([MINE]);
    expect(getCultivar(MINE.id)?.color).toBe('#123456');
  });

  it('name and size a plant added from the palette', () => {
    const garden = gardenWith(MINE);
    store().loadGarden({ ...garden, plantings: [] });
    store().addPlanting({
      parentId: garden.structures[0].id,
      x: 3,
      y: 3,
      cultivarId: 'tomato.mine',
    });
    const [added] = store().garden.plantings;
    expect(added.label).toBe('Mine');
    expect(drawnWidth(added.id)).toBe(1.75);
  });

  it('resize their plants when the collection gives or takes them', () => {
    store().loadGarden(gardenWith(MINE));
    store().setCollection([{ ...MINE, footprintFt: 1 }]);
    expect(drawnWidth()).toBe(1);
  });

  it('have their cell size checked in a tray', () => {
    const large = { ...MINE, seedStarting: { ...MINE.seedStarting, cellSize: 'large' as const } };
    store().loadGarden(gardenWith(large));
    const tray = createTray({ rows: 2, cols: 2, cellSize: 'small', label: 'T' });
    const seedling = { id: 's', cultivarId: 'tomato.mine', trayId: tray.id } as never;
    expect(getSeedlingWarnings(seedling, tray)).toHaveLength(1);
  });
});
