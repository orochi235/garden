import { type Cultivar, getAllCultivars } from '../../model/cultivars';
import { getSpecies } from '../../model/species';

export interface PaletteEntry {
  id: string;
  name: string;
  category: 'structures' | 'zones' | 'plantings';
  /** Species ID for grouping plantings */
  speciesId?: string;
  /** Species display name for section headers */
  speciesName?: string;
  /** Display name within the species group (variety name, or full name if no variety) */
  varietyLabel?: string;
  type: string;
  defaultWidth: number;
  defaultLength: number;
  color: string;
  pattern?: string | null;
  /** The plan entry to link what this places to. Set only on a row of the season plan. */
  planEntryId?: string;
}

const STRUCTURE_AND_ZONE_ITEMS: PaletteEntry[] = [
  // Structures
  {
    id: 'raised-bed',
    name: 'Raised Bed',
    category: 'structures',
    type: 'raised-bed',
    defaultWidth: 4,
    defaultLength: 8,
    color: '#8B6914',
  },
  {
    id: 'pot-small',
    name: 'Small Pot',
    category: 'structures',
    type: 'pot',
    defaultWidth: 1,
    defaultLength: 1,
    color: '#C75B39',
  },
  {
    id: 'pot-large',
    name: 'Large Pot',
    category: 'structures',
    type: 'pot',
    defaultWidth: 2,
    defaultLength: 2,
    color: '#C75B39',
  },
  {
    id: 'felt-planter',
    name: 'Felt Planter',
    category: 'structures',
    type: 'felt-planter',
    defaultWidth: 1.5,
    defaultLength: 1.5,
    color: '#3A3A3A',
  },
  {
    id: 'fence',
    name: 'Fence',
    category: 'structures',
    type: 'fence',
    defaultWidth: 8,
    defaultLength: 0.5,
    color: '#5C4033',
  },
  {
    id: 'trellis',
    name: 'Trellis',
    category: 'structures',
    type: 'trellis',
    defaultWidth: 4,
    defaultLength: 0.5,
    color: '#8B7355',
  },
  {
    id: 'path',
    name: 'Path',
    category: 'structures',
    type: 'path',
    defaultWidth: 2,
    defaultLength: 6,
    color: '#D4C4A8',
  },
  {
    id: 'patio',
    name: 'Patio',
    category: 'structures',
    type: 'patio',
    defaultWidth: 8,
    defaultLength: 8,
    color: '#A0926B',
  },
  // Zones
  {
    id: 'planting-zone',
    name: 'Allow',
    category: 'zones',
    type: 'zone',
    defaultWidth: 4,
    defaultLength: 4,
    color: '#7FB06944',
  },
  {
    id: 'exclusion-zone',
    name: 'Exclude',
    category: 'zones',
    type: 'zone',
    defaultWidth: 3,
    defaultLength: 3,
    color: 'transparent',
    pattern: 'crosshatch',
  },
];

export function plantingEntry(c: Cultivar): PaletteEntry {
  const species = getSpecies(c.speciesId);
  return {
    id: c.id,
    name: c.name,
    category: 'plantings',
    speciesId: c.speciesId,
    speciesName: species?.name ?? c.speciesId,
    varietyLabel: c.variety ?? c.name,
    type: 'planting',
    defaultWidth: 0,
    defaultLength: 0,
    color: c.color,
  };
}

export function buildPaletteItems(cultivars: Cultivar[]): PaletteEntry[] {
  return [...STRUCTURE_AND_ZONE_ITEMS, ...cultivars.map(plantingEntry)];
}

export const paletteItems: PaletteEntry[] = buildPaletteItems(getAllCultivars());

export const categories = [
  { id: 'structures', label: 'Structures' },
  { id: 'zones', label: 'Zones' },
  { id: 'plantings', label: 'Plantings' },
] as const;
