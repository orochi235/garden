import { CROP_TIMING, TIMING_GAPS } from '@eric/planner';
import { describe, expect, it } from 'vitest';
import { getCultivar } from './cultivars';
import { getAllSpecies, getSpecies } from './species';

const covered = [...Object.keys(CROP_TIMING), ...Object.keys(TIMING_GAPS)];

describe('crop timing coverage', () => {
  it('has timing or a stated gap for every species', () => {
    const missing = getAllSpecies()
      .map((species) => species.id)
      .filter((id) => !covered.includes(id));
    expect(missing, `${missing.length} species missing`).toEqual([]);
  });

  // A cultivar override is keyed `species.cultivar`.
  it('has no key eric does not know', () => {
    expect(covered.filter((id) => !getSpecies(id) && !getCultivar(id))).toEqual([]);
  });
});
