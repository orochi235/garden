import { tryParseColor } from '@weasel-js/core';
import cultivarData from '../data/cultivars.json';
import { resolveSeedStarting, type SeedStartingFields } from './floraSeedStarting';
import { getSpecies } from './species';

export type CultivarCategory =
  | 'herbs'
  | 'vegetables'
  | 'greens'
  | 'fruits'
  | 'squash'
  | 'flowers'
  | 'root-vegetables'
  | 'legumes';

export const CATEGORY_ORDER: CultivarCategory[] = [
  'vegetables',
  'greens',
  'fruits',
  'squash',
  'root-vegetables',
  'legumes',
  'herbs',
  'flowers',
];

/** Plural, for headings and filters. */
export const CATEGORY_LABELS: Record<CultivarCategory, string> = {
  vegetables: 'Vegetables',
  greens: 'Greens',
  fruits: 'Fruits',
  squash: 'Squash',
  'root-vegetables': 'Roots',
  legumes: 'Legumes',
  herbs: 'Herbs',
  flowers: 'Flowers',
};

/** Singular, for one item's category cell. */
export const CATEGORY_LABELS_SINGULAR: Record<CultivarCategory, string> = {
  vegetables: 'Vegetable',
  greens: 'Green',
  fruits: 'Fruit',
  squash: 'Squash',
  'root-vegetables': 'Root',
  legumes: 'Legume',
  herbs: 'Herb',
  flowers: 'Flower',
};

/** Raw cultivar entry as stored in JSON — only overrides are present. */
interface CultivarRaw {
  id: string;
  speciesId: string;
  variety: string | null;
  color?: string;
  footprintFt?: number;
  spacingFt?: number;
  heightFt?: number;
  /**
   * Cultivar-level mature-height override (feet). When set, takes precedence
   * over the species default for optimizer scoring (shading) and any other
   * consumer that wants the cultivar-specific value. Null/undefined means
   * fall back to the species `heightFt`.
   */
  heightFtOverride?: number;
  climber?: boolean;
  iconImage?: string;
  iconBgColor?: string;
  seedStarting?: Partial<SeedStartingFields>;
}

/** Resolved cultivar with all fields populated from species defaults. */
export interface Cultivar {
  id: string;
  speciesId: string;
  name: string;
  category: CultivarCategory;
  taxonomicName: string;
  variety: string | null;
  color: string;
  footprintFt: number;
  spacingFt: number;
  /** Mature height in feet. Undefined when neither cultivar nor species supplies a value. */
  heightFt: number | undefined;
  /**
   * Cultivar-level height override (feet), preserved from the raw entry so
   * downstream consumers (e.g. the optimizer adapter) can prefer it over the
   * species default. Undefined/absent means no override; use `heightFt` instead.
   */
  heightFtOverride?: number;
  climber: boolean;
  iconImage: string | null;
  iconBgColor: string | null;
  seedStarting: SeedStartingFields;
}

function resolveCultivar(raw: CultivarRaw): Cultivar {
  const species = getSpecies(raw.speciesId);
  if (!species) {
    throw new Error(`Unknown species "${raw.speciesId}" for cultivar "${raw.id}"`);
  }
  const name = raw.variety ? `${species.name}, ${raw.variety}` : species.name;
  return {
    id: raw.id,
    speciesId: raw.speciesId,
    name,
    category: species.category,
    taxonomicName: species.taxonomicName,
    variety: raw.variety,
    color: raw.color ?? species.color,
    footprintFt: raw.footprintFt ?? species.footprintFt,
    spacingFt: raw.spacingFt ?? species.spacingFt,
    heightFt: raw.heightFtOverride ?? raw.heightFt ?? species.heightFt,
    heightFtOverride: raw.heightFtOverride,
    climber: raw.climber ?? species.climber ?? false,
    iconImage: raw.iconImage ?? species.iconImage,
    iconBgColor: raw.iconBgColor ?? species.iconBgColor,
    seedStarting: resolveSeedStarting(species.seedStarting, raw.seedStarting),
  };
}

const cultivars: Cultivar[] = (cultivarData as CultivarRaw[]).map(resolveCultivar);
const cultivarMap = new Map<string, Cultivar>(cultivars.map((c) => [c.id, c]));

/** The open garden's cultivars that aren't built in, by id. */
let customMap = new Map<string, Cultivar>();

/**
 * Makes `getCultivar` know the custom cultivars in this collection, in place of the last one's.
 * The garden store calls it with the open garden's collection; nothing else should.
 */
export function setCustomCultivars(collection: readonly Cultivar[]): void {
  customMap = new Map(
    collection.filter((c) => c && !cultivarMap.has(c.id)).map((c) => [c.id, completeCultivar(c)]),
  );
}

/**
 * The cultivar a plant in the open garden means: the built-in one, else the garden's own.
 * To tell the two apart, or to read a garden that isn't open, use `getBuiltinCultivar`.
 */
export function getCultivar(id: string): Cultivar | undefined {
  return cultivarMap.get(id) ?? customMap.get(id);
}

export function getBuiltinCultivar(id: string): Cultivar | undefined {
  return cultivarMap.get(id);
}

const completed = new WeakMap<Cultivar, Cultivar>();

/**
 * A custom cultivar with whatever its file left out, or got wrong enough to break a view, taken from
 * its species. The original is left as it is, to be saved as it was read.
 */
export function completeCultivar(custom: Cultivar): Cultivar {
  const known = completed.get(custom);
  if (known) return known;
  const species = getSpecies(custom.speciesId);
  const size = (feet: number | undefined) =>
    typeof feet === 'number' && Number.isFinite(feet) && feet > 0 ? feet : undefined;
  const color = (text: string | null | undefined) =>
    typeof text === 'string' && tryParseColor(text) ? text : undefined;
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : undefined);
  const footprintFt = size(custom.footprintFt) ?? species?.footprintFt ?? 0.5;
  const result: Cultivar = {
    ...custom,
    speciesId: text(custom.speciesId) ?? custom.id,
    name: text(custom.name) ?? species?.name ?? custom.id,
    category: CATEGORY_ORDER.includes(custom.category)
      ? custom.category
      : (species?.category ?? 'vegetables'),
    taxonomicName: text(custom.taxonomicName) ?? species?.taxonomicName ?? '',
    variety: text(custom.variety) ?? null,
    color: color(custom.color) ?? species?.color ?? '#4A7C59',
    footprintFt,
    spacingFt: size(custom.spacingFt) ?? species?.spacingFt ?? footprintFt,
    heightFt: size(custom.heightFt) ?? species?.heightFt,
    climber: custom.climber ?? species?.climber ?? false,
    iconImage: custom.iconImage === undefined ? (species?.iconImage ?? null) : custom.iconImage,
    iconBgColor:
      custom.iconBgColor === undefined
        ? (species?.iconBgColor ?? null)
        : (color(custom.iconBgColor) ?? null),
    seedStarting: resolveSeedStarting(species?.seedStarting, custom.seedStarting),
  };
  completed.set(custom, result);
  return result;
}

export function getAllCultivars(): Cultivar[] {
  return cultivars;
}
