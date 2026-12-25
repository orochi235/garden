import { CROP_TIMING, timingFor } from '@eric/planner';
import { describe, expect, it } from 'vitest';
import type { AlmanacFilters } from '../store/uiStore';
import { defaultCellSizes, passesAlmanacFilters } from './almanacFilter';
import { type Cultivar, getAllCultivars } from './cultivars';
import { DEFAULT_SEED_STARTING_FIELDS } from './floraSeedStarting';
import { getSpecies, type Species } from './species';

const emptyFilters: AlmanacFilters = {
  cellSizes: [],
  seasons: [],
  usdaZone: null,
};

function makeCultivar(over: Partial<Cultivar> = {}): Cultivar {
  return {
    id: 'c',
    speciesId: 's',
    name: 'C',
    category: 'vegetables',
    taxonomicName: '',
    variety: null,
    color: '#fff',
    footprintFt: 1,
    spacingFt: 1,
    heightFt: undefined,
    climber: false,
    iconImage: null,
    iconBgColor: null,
    seedStarting: { ...DEFAULT_SEED_STARTING_FIELDS },
    ...over,
  };
}

function makeSpecies(over: Partial<Species> = {}): Species {
  return {
    id: 's',
    name: 'S',
    taxonomicName: '',
    category: 'vegetables',
    color: '#fff',
    footprintFt: 1,
    spacingFt: 1,
    iconImage: null,
    iconBgColor: null,
    ...over,
  };
}

describe('passesAlmanacFilters', () => {
  it('passes when all filters empty', () => {
    expect(passesAlmanacFilters(makeCultivar(), makeSpecies(), emptyFilters)).toBe(true);
  });

  describe('cellSizes', () => {
    it('passes when cell size is in filter', () => {
      const c = makeCultivar({
        seedStarting: { ...DEFAULT_SEED_STARTING_FIELDS, cellSize: 'small' },
      });
      expect(
        passesAlmanacFilters(c, makeSpecies(), { ...emptyFilters, cellSizes: ['small', 'medium'] }),
      ).toBe(true);
    });

    it('fails when cell size not in filter', () => {
      const c = makeCultivar({
        seedStarting: { ...DEFAULT_SEED_STARTING_FIELDS, cellSize: 'large' },
      });
      expect(
        passesAlmanacFilters(c, makeSpecies(), { ...emptyFilters, cellSizes: ['small'] }),
      ).toBe(false);
    });

    it('cultivar override wins over species default', () => {
      const species = makeSpecies({ seedStarting: { cellSize: 'large' } });
      const c = makeCultivar({
        seedStarting: { ...DEFAULT_SEED_STARTING_FIELDS, cellSize: 'small' },
      });
      expect(passesAlmanacFilters(c, species, { ...emptyFilters, cellSizes: ['small'] })).toBe(
        true,
      );
    });
  });

  // By a crop's own timing, so these name real ones.
  const passes = (cropId: string, filters: Partial<AlmanacFilters>, id = cropId) =>
    passesAlmanacFilters(makeCultivar({ id, speciesId: cropId }), getSpecies(cropId), {
      ...emptyFilters,
      ...filters,
    });

  describe('seasons', () => {
    it.each([
      ['spinach', 'its outdoor date is before last frost', 'cool'],
      ['garlic', 'it counts from first frost', 'cool'],
      ['brussels-sprouts', 'it counts from first frost', 'cool'],
      ['tomato', 'its outdoor date is after last frost', 'warm'],
      ['corn', 'its outdoor date is on last frost', 'warm'],
    ] as const)('takes %s, as %s, for a %s-season crop', (cropId, _, season) => {
      const other = season === 'cool' ? 'warm' : 'cool';
      expect(passes(cropId, { seasons: [season] })).toBe(true);
      expect(passes(cropId, { seasons: [other] })).toBe(false);
      expect(passes(cropId, { seasons: ['cool', 'warm'] })).toBe(true);
    });

    // Their dates wait for last frost, though they like the cold.
    it.each(['parsley', 'cilantro', 'bok-choy', 'cabbage.napa', 'celeriac', 'fennel-bulb'])(
      'takes %s, and its cultivars, for a cool-season crop',
      (id) => {
        const speciesId = id.split('.')[0];
        const cultivars = getAllCultivars().filter((c) => c.speciesId === speciesId);
        expect(cultivars.map((c) => c.id)).toContain(id);
        for (const c of cultivars) {
          expect(passes(speciesId, { seasons: ['cool'] }, c.id)).toBe(true);
          expect(passes(speciesId, { seasons: ['warm'] }, c.id)).toBe(false);
        }
      },
    );

    it('goes by the default method', () => {
      const crop = timingFor('tomato', 'tomato');
      if (!crop) throw new Error('no tomato');
      const early = { anchor: 'last-frost' as const, weeks: { min: -4, ideal: -2, max: 0 } };
      CROP_TIMING['tomato.test'] = {
        ...crop,
        methods: { ...crop.methods, direct: { outdoor: early } },
      };
      try {
        expect(passes('tomato', { seasons: ['cool'] }, 'tomato.test')).toBe(false);
        CROP_TIMING['tomato.test'].defaultMethod = 'direct';
        expect(passes('tomato', { seasons: ['cool'] }, 'tomato.test')).toBe(true);
      } finally {
        delete CROP_TIMING['tomato.test'];
      }
    });

    it('passes a crop without timing', () => {
      expect(passes('lemongrass', { seasons: ['cool'] })).toBe(true);
      expect(passes('lemongrass', { seasons: ['warm'] })).toBe(true);
    });
  });

  describe('usdaZone', () => {
    it("hides a perennial that can't winter there, and only in colder zones", () => {
      const minZone = timingFor('asparagus', 'asparagus')?.minZone;
      expect(minZone).toBe(3);
      expect(passes('asparagus', { usdaZone: 2 })).toBe(false);
      expect(passes('asparagus', { usdaZone: 3 })).toBe(true);
      expect(passes('asparagus', { usdaZone: 13 })).toBe(true);
    });

    it('passes an annual, and a crop without timing, in any zone', () => {
      for (const cropId of ['tomato', 'lemongrass']) {
        expect(passes(cropId, { usdaZone: 1 })).toBe(true);
      }
    });
  });

  it('hides some of the built-in cultivars for each season and a cold zone', () => {
    const hidden = (filters: Partial<AlmanacFilters>) =>
      getAllCultivars().filter((c) => !passes(c.speciesId, filters, c.id)).length;
    for (const filters of [{ seasons: ['cool' as const] }, { seasons: ['warm' as const] }]) {
      expect(hidden(filters)).toBeGreaterThan(10);
    }
    expect(hidden({ usdaZone: 1 })).toBeGreaterThan(0);
  });

  it('combines criteria with AND', () => {
    const c = makeCultivar({
      id: 'spinach',
      speciesId: 'spinach',
      seedStarting: { ...DEFAULT_SEED_STARTING_FIELDS, cellSize: 'small' },
    });
    const filters = { cellSizes: ['small' as const], usdaZone: 6 };
    expect(passesAlmanacFilters(c, undefined, { ...filters, seasons: ['cool'] })).toBe(true);
    expect(passesAlmanacFilters(c, undefined, { ...filters, seasons: ['warm'] })).toBe(false);
  });
});

describe('defaultCellSizes', () => {
  it('returns all three sizes', () => {
    expect(defaultCellSizes()).toEqual(['small', 'medium', 'large']);
  });
});
