import type { CropTiming } from '../types';

export const ROOT_VEGETABLES: Record<string, CropTiming> = {
  carrot: {
    cropId: 'carrot',
    defaultMethod: 'direct',
    methods: {
      direct: {
        // min: UW ('4-6 weeks before'). ideal: USU planting dates, USU carrot, Illinois, CSU #720
        // (all name 2 weeks before). max: Illinois 2017 (April 25, with frost April 22: 3 days).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -2, max: 3 / 7 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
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
        // ideal: USU, USU planting dates, CSU mountain guide, UNH, CSU #720 (all name 2 weeks
        // before).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -2, max: 0 } },
        material: 'seed potatoes',
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.usu.edu/yardandgarden/research/potatoes-in-the-garden',
      'https://extension.colostate.edu/resource/vegetable-gardening-in-the-mountains/',
      'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
    ],
  },
  radish: {
    cropId: 'radish',
    defaultMethod: 'direct',
    methods: {
      direct: {
        // min: Cornell, Purdue, Illinois 2019, Montana. ideal: UNH, CSU #720, CSU mountain guide,
        // Purdue, Colorado guide, Illinois 2019 (all name 4 weeks before). max: Illinois 2017 (April 25,
        // with frost April 22: 3 days). The daikon cultivar shares this spring window, though most
        // sources sow it for fall: none found dates that from a frost for a home garden.
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 3 / 7 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/radishes-in-the-garden',
      'https://www.gardening.cornell.edu/homegardening/scene341b.html',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container',
      'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.colostate.edu/resource/vegetable-gardening-in-the-mountains/',
      'https://growgive.extension.colostate.edu/wp-content/uploads/sites/63/2021/01/Colorado-Vegetable-Guide-2.1.pdf',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
    ],
  },
  beet: {
    cropId: 'beet',
    defaultMethod: 'direct',
    methods: {
      direct: {
        // min: Illinois 2019. ideal: USU, USU planting dates, CSU #720, Purdue, Illinois 2019, Maine
        // (all name 2 weeks before). max: Illinois 2017.
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -2, max: 3 / 7 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/beets-in-the-garden',
      'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension.umaine.edu/gardening/manual/propagation/plant-from-spring-to-fall/',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
    ],
  },
  turnip: {
    cropId: 'turnip',
    defaultMethod: 'direct',
    methods: {
      direct: {
        // min: Purdue, Montana. ideal: UNH, CSU #720, CSU mountain guide, Purdue, Illinois 2017, Penn
        // State (all name 4 weeks before). max: Illinois 2017 (April 10, with frost April 22: 12 days
        // before).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: -12 / 7 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/rutabagas-and-turnips-in-the-garden',
      'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.colostate.edu/resource/vegetable-gardening-in-the-mountains/',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
      'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container',
      'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-seed-planting-guide/@@download/file/Vegetable-Seed-Planting-Guide.pdf',
    ],
  },
  rutabaga: {
    cropId: 'rutabaga',
    defaultMethod: 'direct',
    methods: {
      direct: {
        // A fall crop, so counted from first frost: Illinois says it is best grown that way, and
        // Maryland finds a spring crop impractical there. USU says both fall only and spring in cooler
        // places. min: Illinois ('about 100 days before'). ideal: Maryland ('at least 90 days
        // before'), nearer the midpoint than Illinois's 100, each named once. max: USU (sow 75 days
        // before maturity, itself 2 to 3 weeks after first frost: 54 days before at the latest). USU's
        // figure is for early-maturing cultivars, so it sets no ideal.
        outdoor: { anchor: 'first-frost', weeks: { min: -100 / 7, ideal: -90 / 7, max: -54 / 7 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/rutabagas-and-turnips-in-the-garden',
      'https://extension.illinois.edu/gardening/turnip',
      'https://extension.umd.edu/sites/extension.umd.edu/files/2021-03/Radishes.pdf',
    ],
  },
  'sweet-potato': {
    cropId: 'sweet-potato',
    defaultMethod: 'plant',
    methods: {
      plant: {
        // min: USU ('after the danger of frost is over'). ideal: UNH, Purdue HO-186, Penn State (all
        // name 2 weeks after). max: Purdue HO-136.
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 4 } },
        material: 'slips',
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/sweet-potatoes-in-the-garden',
      'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
      'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-transplanting-guide/@@download/file/Vegetable-Transplanting-Guide.pdf',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-136-w.html',
    ],
  },
  celeriac: {
    cropId: 'celeriac',
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: Cornell ('about 2 weeks before'). ideal, max: Kentucky and the New England guide
        // set out after frost and warn that cold makes it bolt, which for a hardy crop names 0.
        outdoor: { anchor: 'last-frost', weeks: { min: -2, ideal: 0, max: 0 } },
        // Kentucky and the New England guide: 10 to 12 weeks before transplanting.
        weeksIndoors: { min: 10, ideal: 11, max: 12, idealIsMidpoint: true },
      },
    },
    sources: [
      'https://www.gardening.cornell.edu/homegardening/scene810e.html',
      'https://publications.ca.uky.edu/sites/publications.ca.uky.edu/files/celery.pdf',
      'https://nevegetable.org/crops/celery-and-celeriac',
    ],
  },
};
