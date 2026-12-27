import type { CropTiming } from '../types';

const MISSOURI = 'https://extension.missouri.edu/publications/g6570';

// Zucchini and other summer squash.
const SUMMER_SQUASH: Omit<CropTiming, 'cropId'> = {
  defaultMethod: 'direct',
  // ends: Iowa, Maryland, and Home Living Handbook. No page gives a length of picking.
  ends: 'frost',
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
    'https://yardandgarden.extension.iastate.edu/how-to/late-season-harvest-vegetable-garden',
    'https://extension.umd.edu/resource/summer-squash-and-zucchini',
    'https://homelivinghandbook.com/how-long-will-zucchini-summer-squash-grow',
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
    // ends: Maryland, Illinois, and Massachusetts.
    ends: 'picked',
    frostTender: true,
    methods: {
      indoors: {
        // min: USU ('after' frost). ideal: USU planting dates (pumpkin plants), UNH, Purdue, CSU,
        // Illinois 2019 (2 weeks). max: Illinois 2017 (June 1, with frost April 22: 40 days).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 40 / 7 } },
        // min: CSU (2). max: Missouri (6, for pumpkins). ideal: 3, named by VT, UNH, CSU, and
        // Missouri (for squash).
        weeksIndoors: { min: 2, ideal: 3, max: 6 },
        // first, min: NC State. ideal: Montana. max: Montana.
        // lasts: Maryland has all the fruit cut at about the same time.
        picking: { first: { min: 42, ideal: 80, max: 120 }, lasts: { min: 0, ideal: 0, max: 0 } },
      },
      direct: {
        // min: USU, VT ('after' frost). ideal: USU planting dates, Purdue, CSU, Illinois 2019 (2
        // weeks). max: Illinois 2017.
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 40 / 7 } },
        // first, min: Maryland. ideal: Virginia Tech, Maryland, Montana, and 4 more. max: Virginia
        // Tech.
        // lasts: as above.
        picking: { first: { min: 60, ideal: 100, max: 140 }, lasts: { min: 0, ideal: 0, max: 0 } },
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
      'https://extension.umd.edu/resource/growing-winter-squash-home-garden',
      'https://extension.illinois.edu/gardening-site/winter-squash',
      'https://www.umass.edu/agriculture-food-environment/home-lawn-garden/fact-sheets/pumpkins-squash-growing-tips',
      'https://content.ces.ncsu.edu/central-north-carolina-planting-calendar-for-annual-vegetables-fruits-and-herbs',
      'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container',
    ],
  },
};
