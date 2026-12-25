import speciesData from '../data/species.json';
import type { CultivarCategory } from './cultivars';
import type { SeedStartingFields } from './floraSeedStarting';

export interface Species {
  id: string;
  name: string;
  taxonomicName: string;
  category: CultivarCategory;
  color: string;
  footprintFt: number;
  spacingFt: number;
  iconImage: string | null;
  iconBgColor: string | null;
  seedStarting?: Partial<SeedStartingFields>;
  /** Mature plant height in feet. Optional — used by sun-shading objective. */
  heightFt?: number;
  /** True for vining/climbing cultivars that prefer a trellis edge. */
  climber?: boolean;
}

const species: Species[] = speciesData as Species[];
const speciesMap = new Map<string, Species>(species.map((s) => [s.id, s]));

export function getSpecies(id: string): Species | undefined {
  return speciesMap.get(id);
}

export function getAllSpecies(): Species[] {
  return species;
}
