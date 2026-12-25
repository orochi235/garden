import { afterEach, describe, expect, it } from 'vitest';
import type { Cultivar, CultivarCategory } from './cultivars';
import { getAllCultivars, getBuiltinCultivar, getCultivar, setCustomCultivars } from './cultivars';

const VALID_CATEGORIES: CultivarCategory[] = [
  'herbs',
  'vegetables',
  'greens',
  'fruits',
  'squash',
  'flowers',
  'root-vegetables',
  'legumes',
];

describe('cultivar registry', () => {
  it('getAllCultivars returns all entries', () => {
    const all = getAllCultivars();
    expect(all.length).toBeGreaterThanOrEqual(6);
    expect(all[0]).toHaveProperty('id');
    expect(all[0]).toHaveProperty('name');
    expect(all[0]).toHaveProperty('taxonomicName');
    expect(all[0]).toHaveProperty('color');
    expect(all[0]).toHaveProperty('footprintFt');
    expect(all[0]).toHaveProperty('spacingFt');
  });

  it('getCultivar returns a known cultivar by id', () => {
    const tomato = getCultivar('tomato');
    expect(tomato).toBeDefined();
    expect(tomato!.name).toBe('Tomato');
    expect(tomato!.taxonomicName).toBe('Solanum lycopersicum');
  });

  it('getCultivar returns undefined for unknown id', () => {
    expect(getCultivar('nonexistent')).toBeUndefined();
  });

  it('every cultivar has a valid category', () => {
    for (const c of getAllCultivars()) {
      expect(VALID_CATEGORIES).toContain(c.category);
    }
  });

  it('every cultivar has positive spacingFt and footprintFt', () => {
    for (const c of getAllCultivars()) {
      expect(c.spacingFt).toBeGreaterThan(0);
      expect(c.footprintFt).toBeGreaterThan(0);
    }
  });

  it('every cultivar has a unique id', () => {
    const ids = getAllCultivars().map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('contains cultivars across multiple categories', () => {
    const categories = new Set(getAllCultivars().map((c) => c.category));
    expect(categories.size).toBeGreaterThanOrEqual(4);
  });

  it('every cultivar has a speciesId', () => {
    for (const c of getAllCultivars()) {
      expect(c.speciesId).toBeTruthy();
    }
  });

  it('cultivar inherits defaults from species', () => {
    const tomato = getCultivar('tomato');
    expect(tomato).toBeDefined();
    expect(tomato!.category).toBe('fruits');
  });

  it('cultivar overrides species color', () => {
    const bk = getCultivar('tomato.black-krim');
    expect(bk).toBeDefined();
    expect(bk!.color).toBe('#6B2D3A');
    expect(bk!.name).toBe('Tomato, Black Krim');
  });

  it('cultivar name is composed from species name and variety', () => {
    const thai = getCultivar('basil.thai');
    expect(thai).toBeDefined();
    expect(thai!.name).toBe('Basil, Thai');
    expect(thai!.variety).toBe('Thai');
  });

  it('cultivar id uses species.variety format', () => {
    const all = getAllCultivars();
    for (const c of all) {
      if (c.variety) {
        expect(c.id).toMatch(/^.+\..+$/);
        expect(c.id.startsWith(`${c.speciesId}.`)).toBe(true);
      } else {
        expect(c.id).toBe(c.speciesId);
      }
    }
  });
});

describe('Cultivar climber/height resolution', () => {
  it('defaults climber to false when unspecified', () => {
    const c = getAllCultivars().find((x) => x.climber === false);
    expect(c).toBeDefined();
  });

  it('exposes heightFt as a number or undefined (never null)', () => {
    for (const c of getAllCultivars()) {
      expect(c.heightFt === undefined || typeof c.heightFt === 'number').toBe(true);
    }
  });
});

describe('custom cultivars', () => {
  afterEach(() => setCustomCultivars([]));

  const roma = getBuiltinCultivar('tomato.roma')!;
  const mine: Cultivar = { ...roma, id: 'tomato.mine', name: 'Mine', color: '#123456' };

  it("finds the open garden's, and says they are not built in", () => {
    setCustomCultivars([mine]);
    expect(getCultivar('tomato.mine')).toEqual(mine);
    expect(getBuiltinCultivar('tomato.mine')).toBeUndefined();
    expect(getAllCultivars().some((c) => c.id === 'tomato.mine')).toBe(false);
  });

  it("forgets the last garden's when given the next one's", () => {
    setCustomCultivars([mine]);
    setCustomCultivars([{ ...mine, id: 'tomato.yours' }]);
    expect(getCultivar('tomato.mine')).toBeUndefined();
    expect(getCultivar('tomato.yours')).toBeDefined();
  });

  it('keeps to the built-in one when a collection has the same id', () => {
    setCustomCultivars([{ ...roma, color: '#123456' }]);
    expect(getCultivar('tomato.roma')).toBe(roma);
  });

  // An opened file is only checked for an id and a color, and the canvas needs more than that.
  it("fills what a file left out from the species, and doesn't change the file's copy", () => {
    const partial = { id: 'tomato.mine', speciesId: 'tomato', color: 'not a color' } as Cultivar;
    setCustomCultivars([partial]);
    const plain = getBuiltinCultivar('tomato')!;
    expect(getCultivar('tomato.mine')).toMatchObject({
      name: 'Tomato',
      category: plain.category,
      color: plain.color,
      footprintFt: plain.footprintFt,
      spacingFt: plain.spacingFt,
      seedStarting: plain.seedStarting,
    });
    expect(Object.keys(partial)).toEqual(['id', 'speciesId', 'color']);
  });

  it('takes text that is no text, and a category that is none, as left out', () => {
    setCustomCultivars([
      {
        id: 'tomato.mine',
        speciesId: 'tomato',
        color: '#123456',
        name: 7,
        variety: 7,
        category: 'rocks',
      } as unknown as Cultivar,
      { id: 'moon.pie', color: '#123456' } as Cultivar,
    ]);
    expect(getCultivar('tomato.mine')).toMatchObject({
      name: 'Tomato',
      variety: null,
      category: getBuiltinCultivar('tomato')!.category,
    });
    expect(getCultivar('moon.pie')).toMatchObject({ speciesId: 'moon.pie', name: 'moon.pie' });
  });

  it('can still be drawn when its species is unknown and its size is no size', () => {
    setCustomCultivars([
      { id: 'moon.pie', speciesId: 'moon', color: '#123456', footprintFt: -1 } as Cultivar,
    ]);
    expect(getCultivar('moon.pie')).toMatchObject({
      name: 'moon.pie',
      color: '#123456',
      footprintFt: 0.5,
      spacingFt: 0.5,
    });
  });
});
