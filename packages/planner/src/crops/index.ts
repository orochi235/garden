import type { TimingLookup } from '../rules';
import type { CropTiming } from '../types';
import { FLOWERS } from './flowers';
import { FRUITS } from './fruits';
import { GREENS } from './greens';
import { HERBS } from './herbs';
import { LEGUMES } from './legumes';
import { ROOT_VEGETABLES } from './root-vegetables';
import { SQUASH } from './squash';
import { VEGETABLES } from './vegetables';

/** Keyed by species id, or by cultivar id for a cultivar that differs from its species. */
export const CROP_TIMING: Record<string, CropTiming> = {
  ...VEGETABLES,
  ...GREENS,
  ...FRUITS,
  ...SQUASH,
  ...ROOT_VEGETABLES,
  ...LEGUMES,
  ...HERBS,
  ...FLOWERS,
};

/** Species with no usable source, each with what was searched. */
export const TIMING_GAPS: Record<string, string> = {
  lemongrass:
    'No source numbers when to set it out. Utah, Wisconsin, California, Johnny’s, West Coast ' +
    'Seeds, and Burpee say only after frost or once warm, Mississippi says only spring, and ' +
    'Illinois and NC State give no date. Oklahoma’s 6 weeks before last frost is left out: the ' +
    'crop is frost-tender.',
};

/**
 * Picked crops with a harvest number no usable source gives, each with what is missing. One with no
 * length of harvest is taken as lifted all at once.
 */
export const HARVEST_GAPS: Record<string, string> = {
  arugula:
    'No source gives a length of harvest. Wisconsin, California, Florida, Clemson, and Illinois ' +
    'say it can be cut again, but not for how long, and Toronto’s 1 week is for baby arugula.',
  celeriac:
    'No source gives a length of harvest. The New England guide says it holds fairly well in the ' +
    'field, and Kentucky that it is harvested from late summer through fall.',
  cilantro:
    'No source gives days from transplanting. Illinois and Wisconsin say it transplants poorly.',
  'fennel-bulb': 'No source gives a length of harvest.',
  shallot: 'No source gives a length of harvest.',
};

export const timingFor: TimingLookup = (cropId, cultivarId) =>
  [cultivarId, cropId]
    .filter((id) => Object.hasOwn(CROP_TIMING, id))
    .map((id) => CROP_TIMING[id])[0];
