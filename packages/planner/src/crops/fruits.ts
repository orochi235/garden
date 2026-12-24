import type { CropTiming } from '../types';

export const FRUITS: Record<string, CropTiming> = {
  tomato: {
    cropId: 'tomato',
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: UMN, USU ('after all frost danger'). ideal: USU planting dates, Purdue ('2 weeks').
        // max: Illinois 2017 (May 10, with frost April 22: 18 days).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 18 / 7 } },
        // min, max: UW (4 to 8 weeks). ideal: midpoint.
        weeksIndoors: { min: 4, ideal: 6, max: 8, idealIsMidpoint: true },
        // Clemson ('a week before transplanting').
        hardenOffDays: 7,
      },
      direct: {
        // min, ideal: USU ('two weeks before'). max: USU (10 days before).
        outdoor: { anchor: 'last-frost', weeks: { min: -2, ideal: -2, max: -10 / 7 } },
      },
    },
    sources: [
      'https://extension.umn.edu/vegetables/growing-tomatoes',
      'https://extension.usu.edu/yardandgarden/research/tomatoes-in-the-garden',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
      'https://hort.extension.wisc.edu/articles/home-grown-tomatoes-wisconsin/',
      'https://hgic.clemson.edu/factsheet/tomato/',
      'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
      'https://extension.purdue.edu/foodlink/food.php?food=tomato',
    ],
  },
};
