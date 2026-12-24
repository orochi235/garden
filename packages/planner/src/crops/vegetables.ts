import type { CropTiming } from '../types';

export const VEGETABLES: Record<string, CropTiming> = {
  garlic: {
    cropId: 'garlic',
    defaultMethod: 'plant',
    methods: {
      plant: {
        // min: CSU Boulder ('6 to 8 weeks before'). max: UMN ('one or two weeks after'), UW.
        // ideal: midpoint.
        outdoor: {
          anchor: 'first-frost',
          weeks: { min: -8, ideal: -3, max: 2, idealIsMidpoint: true },
        },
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
      indoors: {
        // UNH asparagus ('after all danger of frost has passed').
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 0, max: 0 } },
        // min, max: UNH asparagus ('6 to 8 weeks before planting'). ideal: midpoint.
        weeksIndoors: { min: 6, ideal: 7, max: 8, idealIsMidpoint: true },
      },
    },
    // Montana State ('some cultivars are hardy to Zone 2').
    minZone: 2,
    sources: [
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension.oregonstate.edu/news/growing-asparagus-takes-patience-rewards-gardeners-years',
      'https://extension.unh.edu/resource/growing-vegetables-asparagus-fact-sheet',
      'https://www.montana.edu/extension/powderriver/documents/vegetablegarden/MT198365AG.pdf',
    ],
  },
};
