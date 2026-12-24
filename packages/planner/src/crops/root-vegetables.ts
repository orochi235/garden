import type { CropTiming } from '../types';

export const ROOT_VEGETABLES: Record<string, CropTiming> = {
  carrot: {
    cropId: 'carrot',
    defaultMethod: 'direct',
    methods: {
      direct: {
        // min: UW ('4-6 weeks before'). ideal: CSU mountain guide ('four weeks before').
        // max: CSU #720 ('0-2 weeks before').
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 0 } },
      },
    },
    sources: [
      'https://hort.extension.wisc.edu/files/2023/12/A3905-05.pdf',
      'https://extension.colostate.edu/resource/vegetable-gardening-in-the-mountains/',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.usu.edu/yardandgarden/research/carrots-in-the-garden',
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
    ],
  },
  potato: {
    cropId: 'potato',
    defaultMethod: 'plant',
    methods: {
      plant: {
        // min: Illinois ('four to six weeks ahead'). max: CSU #720 ('0-2 weeks before').
        // ideal: USU, CSU mountain guide, UNH, CSU #720 (all name 2 weeks before).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -2, max: 0 } },
        material: 'seed potatoes',
      },
    },
    sources: [
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.usu.edu/yardandgarden/research/potatoes-in-the-garden',
      'https://extension.colostate.edu/resource/vegetable-gardening-in-the-mountains/',
      'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
    ],
  },
};
