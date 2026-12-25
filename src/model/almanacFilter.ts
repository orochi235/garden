import type { AlmanacFilters } from '../store/uiStore';
import type { Cultivar } from './cultivars';
import { resolveSeedStarting, type SeedStartingFields } from './floraSeedStarting';
import type { CellSize } from './nursery';
import type { Species } from './species';

/**
 * Should this cultivar pass the active almanac filters?
 *
 * Each criterion uses a "missing data passes" rule: if the underlying species/cultivar
 * does not have data for that criterion, the filter does not exclude it. Only rows with
 * concrete data that fails the criterion are filtered out.
 */
export function passesAlmanacFilters(
  cultivar: Cultivar,
  species: Species | undefined,
  filters: AlmanacFilters,
): boolean {
  const seedStarting = resolveSeedStarting(species?.seedStarting, cultivar.seedStarting);

  if (filters.cellSizes.length > 0 && !filters.cellSizes.includes(seedStarting.cellSize)) {
    return false;
  }

  if (filters.seasons.length > 0) {
    const seasons = species?.seasons ?? null;
    if (seasons && !seasons.some((s) => filters.seasons.includes(s))) return false;
  }

  if (filters.usdaZone != null) {
    const zr = species?.usdaZones;
    if (zr && (filters.usdaZone < zr.min || filters.usdaZone > zr.max)) return false;
  }

  return true;
}

export function defaultCellSizes(): CellSize[] {
  return ['small', 'medium', 'large'];
}

export type { SeedStartingFields };
