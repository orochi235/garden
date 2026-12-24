import type { CropTiming } from '../types';

export const VEGETABLES: Record<string, CropTiming> = {
  garlic: {
    cropId: 'garlic',
    defaultMethod: 'plant',
    methods: {
      plant: {
        // min: CSU Boulder ('6 to 8 weeks before'). max: UMN ('one or two weeks after'), UW.
        // ideal: UMN, UW ('one or two weeks after'). The midpoint, -3, is outside what they give.
        outdoor: { anchor: 'first-frost', weeks: { min: -8, ideal: 1, max: 2 } },
        material: 'cloves',
      },
    },
    sources: [
      'https://boulder.extension.colostate.edu/wp-content/uploads/sites/7/2019/03/2018-September-Newsletter.pdf',
      'https://extension.umn.edu/vegetables/growing-garlic',
      'https://hort.extension.wisc.edu/articles/garlic-allium-sativum/',
    ],
  },
  asparagus: {
    cropId: 'asparagus',
    defaultMethod: 'plant',
    methods: {
      plant: {
        // min: Illinois ('four to six weeks ahead'). max: OSU ('three to four weeks').
        // ideal: midpoint.
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -6, ideal: -4.5, max: -3, idealIsMidpoint: true },
        },
        material: 'crowns',
      },
    },
    // Montana State ('most cultivars of asparagus are hardy to USDA Zone 3').
    minZone: 3,
    sources: [
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension.oregonstate.edu/news/growing-asparagus-takes-patience-rewards-gardeners-years',
      'https://www.montana.edu/extension/powderriver/documents/vegetablegarden/MT198365AG.pdf',
    ],
  },
};
