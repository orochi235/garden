import type { CropTiming } from '../types';

export const LEGUMES: Record<string, CropTiming> = {
  peas: {
    cropId: 'peas',
    defaultMethod: 'direct',
    methods: {
      direct: {
        // min: Purdue, Illinois 2019, Montana. ideal: CSU #720, CSU mountain guide, Purdue, Illinois
        // 2017, Illinois 2019, Montana (all name 4 weeks before). max: Montana.
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 3 } },
      },
    },
    sources: [
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.colostate.edu/resource/vegetable-gardening-in-the-mountains/',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
    ],
  },
  bean: {
    cropId: 'bean',
    defaultMethod: 'direct',
    methods: {
      direct: {
        // min: USU, Montana, Maine. ideal: USU planting dates, CSU #720, Maryland (they name the frost
        // date, tying those three at 1 week before, and 0 is nearer the midpoint). max: Illinois 2017
        // (May 10, with frost April 22: 18 days).
        outdoor: { anchor: 'last-frost', weeks: { min: -1, ideal: 0, max: 18 / 7 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/beans-in-the-garden',
      'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container',
      'https://extension.umaine.edu/gardening/manual/propagation/plant-from-spring-to-fall/',
      'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.umd.edu/resource/growing-beans-home-garden',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
    ],
  },
};
