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

export const timingFor: TimingLookup = (cropId, cultivarId) =>
  [cultivarId, cropId]
    .filter((id) => Object.hasOwn(CROP_TIMING, id))
    .map((id) => CROP_TIMING[id])[0];
