import type { CropTiming } from '../types';

const MISSOURI = 'https://extension.missouri.edu/publications/g6570';

// Zucchini and other summer squash.
const SUMMER_SQUASH: Omit<CropTiming, 'cropId'> = {
  defaultMethod: 'direct',
  methods: {
    indoors: {
      // min: Clemson, UMN ('after' frost), Illinois 2019 (on the frost date). ideal: UNH, Purdue
      // (2 weeks). max: Illinois 2017 (May 10, with frost April 22: 18 days).
      outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 18 / 7 } },
      // min: CSU (2). max: Missouri (5). ideal: 3, named by VT, UNH, CSU, and Missouri.
      weeksIndoors: { min: 2, ideal: 3, max: 5 },
    },
    direct: {
      // min, ideal: USU planting dates, CSU, Illinois 2019 (on the frost date). max: Illinois 2017.
      outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 0, max: 18 / 7 } },
    },
  },
  sources: [
    'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
    'https://extension.colostate.edu/resource/vegetable-planting-guide/',
    'https://extension.colostate.edu/resource/cucumbers-pumpkins-squash-and-melons/',
    'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
    'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
    'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
    'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
    'https://extension.umn.edu/vegetables/planting-vegetable-garden',
    'https://hgic.clemson.edu/factsheet/summer-squash/',
    'https://www.pubs.ext.vt.edu/426/426-406/426-406.html',
    MISSOURI,
  ],
};

export const SQUASH: Record<string, CropTiming> = {
  zucchini: { cropId: 'zucchini', ...SUMMER_SQUASH },
  'summer-squash': { cropId: 'summer-squash', ...SUMMER_SQUASH },
  // The squash species is mostly pumpkins and winter squash, so its summer cultivar is separate.
  'squash.summer': { cropId: 'squash', ...SUMMER_SQUASH },
  squash: {
    cropId: 'squash',
    defaultMethod: 'direct',
    methods: {
      indoors: {
        // min: USU ('after' frost). ideal: USU planting dates (pumpkin plants), UNH, Purdue, CSU,
        // Illinois 2019 (2 weeks). max: Illinois 2017 (June 1, with frost April 22: 40 days).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 40 / 7 } },
        // min: CSU (2). max: Missouri (6, for pumpkins). ideal: 3, named by VT, UNH, CSU, and
        // Missouri (for squash).
        weeksIndoors: { min: 2, ideal: 3, max: 6 },
      },
      direct: {
        // min: USU, VT ('after' frost). ideal: USU planting dates, Purdue, CSU, Illinois 2019 (2
        // weeks). max: Illinois 2017.
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 40 / 7 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/pumpkins-in-the-garden',
      'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.colostate.edu/resource/cucumbers-pumpkins-squash-and-melons/',
      'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
      'https://www.pubs.ext.vt.edu/426/426-406/426-406.html',
      MISSOURI,
    ],
  },
};
