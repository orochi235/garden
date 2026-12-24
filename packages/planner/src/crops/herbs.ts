import type { CropTiming } from '../types';

// No source times a cultivar of these differently, so there are no overrides.

const UNH =
  'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet';
const USU_DATES =
  'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah';
const CSU = 'https://extension.colostate.edu/resource/vegetable-planting-guide/';
const NDSU_CHART = 'https://www.library.nd.gov/statedocs/NDSUExtensionService/h1139.pdf';
const MISSISSIPPI = 'https://extension.msstate.edu/sites/default/files/publications/P3616_web.pdf';
const IOWA_GERMINATION =
  'https://yardandgarden.extension.iastate.edu/how-to/germination-requirements-annuals-and-vegetables';
const IOWA_DILL_FENNEL =
  'https://yardandgarden.extension.iastate.edu/how-to/all-about-dill-and-fennel';
const MINNESOTA_HERBS = 'https://extension.umn.edu/yard-and-garden/growing-herbs';
const MISSOURI_HERBS =
  'https://extension.missouri.edu/media/wysiwyg/Extensiondata/Pub/pdf/agguides/hort/g06470.pdf';

export const HERBS: Record<string, CropTiming> = {
  basil: {
    cropId: 'basil',
    // New Hampshire says to start it indoors and set out transplants.
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: Utah basil, Iowa ('after' frost). ideal, max: UNH, North Dakota (2 weeks after).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 2 } },
        // min: Illinois (3). ideal: UNH, Minnesota, Utah, Penn State, Iowa, Mississippi (6).
        // max: UNH, Minnesota (8).
        weeksIndoors: { min: 3, ideal: 6, max: 8 },
      },
      direct: {
        // min: Minnesota ('after danger of spring frosts'). max: Botanical Interests (2 weeks
        // after), since no extension page numbers a sowing date. ideal: midpoint.
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: 0, ideal: 1, max: 2, idealIsMidpoint: true },
        },
      },
    },
    sources: [
      UNH,
      NDSU_CHART,
      'https://extension.umn.edu/vegetables/growing-basil',
      'https://extension.usu.edu/yardandgarden/research/basil-in-the-garden',
      'https://extension.illinois.edu/herbs/basil',
      'https://extension.psu.edu/herb-garden-plants-basil',
      'https://yardandgarden.extension.iastate.edu/how-to/growing-basil-home-garden',
      IOWA_GERMINATION,
      MISSISSIPPI,
      'https://www.botanicalinterests.com/collections/basil-Sow-and-Grow-Guide',
    ],
  },
  parsley: {
    cropId: 'parsley',
    // New Hampshire says to start it indoors, and NC State that seedlings are easier because
    // germination is slow.
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: UNH, North Dakota (3 weeks before). ideal, max: CSU (0 weeks before), NC State,
        // Maryland ('after' frost, for a hardy crop).
        outdoor: { anchor: 'last-frost', weeks: { min: -3, ideal: 0, max: 0 } },
        // min: Iowa, Minnesota herbs (6). ideal: Iowa, Minnesota herbs, Mississippi (8).
        // max: UNH, Mississippi (10).
        weeksIndoors: { min: 6, ideal: 8, max: 10 },
      },
      direct: {
        // min: Utah planting dates, CSU (2 weeks before). ideal, max: CSU, NC State, Minnesota
        // parsley ('after' frost).
        outdoor: { anchor: 'last-frost', weeks: { min: -2, ideal: 0, max: 0 } },
      },
    },
    sources: [
      UNH,
      NDSU_CHART,
      CSU,
      USU_DATES,
      MISSISSIPPI,
      IOWA_GERMINATION,
      MINNESOTA_HERBS,
      'https://extension.umn.edu/vegetables/growing-parsley',
      'https://plants.ces.ncsu.edu/plants/petroselinum-crispum/',
      'https://extension.umd.edu/resource/care-herbs-and-starting-herbs-seed',
    ],
  },
  cilantro: {
    cropId: 'cilantro',
    // Illinois says its tap root makes it difficult to transplant.
    defaultMethod: 'direct',
    // Missouri marks it a hardy annual, so 'after' frost below names 0.
    methods: {
      indoors: {
        // min, ideal, max: Utah cilantro, Minnesota herbs ('after' frost).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 0, max: 0 } },
        // min: Utah cilantro (4). ideal: Utah cilantro, Minnesota herbs (6). max: Minnesota
        // herbs (8).
        weeksIndoors: { min: 4, ideal: 6, max: 8 },
      },
      direct: {
        // min, ideal, max: Utah cilantro, Illinois, Washington State ('after' frost).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 0, max: 0 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/cilantro-coriander-in-the-garden',
      'https://extension.illinois.edu/herbs/cilantro',
      'https://extension.wsu.edu/king/mg-home/gardening-resources/tip-sheets/tip-sheet-8',
      MINNESOTA_HERBS,
      MISSOURI_HERBS,
    ],
  },
  dill: {
    cropId: 'dill',
    defaultMethod: 'direct',
    methods: {
      direct: {
        // min: Wisconsin, NC State, Illinois, Iowa (2 weeks before). ideal: the same four (1).
        // max: Minnesota dill, Iowa, Missouri ('after' frost, for a hardy crop).
        // Wisconsin and NC State count from the last hard frost, Illinois and Iowa from the last
        // frost.
        outdoor: { anchor: 'last-frost', weeks: { min: -2, ideal: -1, max: 0 } },
      },
    },
    sources: [
      'https://hort.extension.wisc.edu/articles/dill/',
      'https://plants.ces.ncsu.edu/plants/anethum-graveolens/',
      'https://extension.illinois.edu/herbs/dill',
      IOWA_DILL_FENNEL,
      'https://extension.umn.edu/vegetables/growing-dill',
      MISSOURI_HERBS,
    ],
  },
  marjoram: {
    cropId: 'marjoram',
    // North Dakota starts it indoors. It is a tender perennial grown as an annual, so it has no
    // minZone.
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: Minnesota herbs ('after the danger of frost'). ideal, max: North Dakota (2 weeks
        // after).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 2 } },
        // min: Minnesota herbs (6). ideal, max: Minnesota herbs, North Dakota (8, from its sowing
        // and set-out dates).
        weeksIndoors: { min: 6, ideal: 8, max: 8 },
      },
    },
    sources: [NDSU_CHART, MINNESOTA_HERBS],
  },
  // A perennial that colder zones grow as an annual, so it has no minZone.
  fennel: {
    cropId: 'fennel',
    // Iowa and Illinois say it does not transplant well.
    defaultMethod: 'direct',
    methods: {
      direct: {
        // min, ideal, max: Wisconsin, Illinois, Iowa, Missouri ('after' frost, for a hardy crop).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 0, max: 0 } },
      },
    },
    sources: [
      'https://hort.extension.wisc.edu/articles/fennel-foeniculum-vulgare/',
      'https://extension.illinois.edu/herbs/fennel',
      IOWA_DILL_FENNEL,
      MISSOURI_HERBS,
    ],
  },
};
