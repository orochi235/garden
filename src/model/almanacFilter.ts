import { timingFor } from '@eric/planner';
import type { AlmanacFilters } from '../store/uiStore';
import type { Cultivar } from './cultivars';
import { resolveSeedStarting, type SeedStartingFields } from './floraSeedStarting';
import type { CellSize } from './nursery';
import type { Species } from './species';

export type Season = 'cool' | 'warm';

/**
 * Should this cultivar pass the active almanac filters?
 *
 * Season and zone come from the planner's timing for the crop. A crop without timing passes both,
 * and an annual passes any zone.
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

  const season = seasonOf(cultivar);
  if (filters.seasons.length > 0 && season && !filters.seasons.includes(season)) return false;

  const minZone = timingFor(cultivar.speciesId, cultivar.id)?.minZone;
  return filters.usdaZone == null || minZone === undefined || filters.usdaZone >= minZone;
}

/**
 * Cool-season crops whose dates look like a warm-season one's, by species. Extension guides set these
 * out at or after last frost, some because cold makes a young plant bolt, so the date says when frost
 * is over and not what weather the crop likes. `cabbage` is for napa: other cabbages go out earlier.
 */
const COOL_BY_NATURE = new Set([
  'parsley',
  'cilantro',
  'bok-choy',
  'cabbage',
  'celeriac',
  'fennel-bulb',
]);

/**
 * Cool when the crop is in `COOL_BY_NATURE`, or, grown by its default method, goes outdoors before
 * last frost or by a date counted from first frost. Otherwise warm.
 */
function seasonOf(cultivar: Cultivar): Season | undefined {
  const timing = timingFor(cultivar.speciesId, cultivar.id);
  const outdoor = timing?.methods[timing.defaultMethod]?.outdoor;
  if (!outdoor) return undefined;
  if (COOL_BY_NATURE.has(cultivar.speciesId)) return 'cool';
  return outdoor.anchor === 'first-frost' || outdoor.weeks.ideal < 0 ? 'cool' : 'warm';
}

export function defaultCellSizes(): CellSize[] {
  return ['small', 'medium', 'large'];
}

export type { SeedStartingFields };
