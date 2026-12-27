import type { CropTiming, MethodTiming } from '../types';

// The only cultivar overrides are zones: no source times a cultivar of these on other dates.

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
const OKLAHOMA = 'https://pods.okstate.edu/fact-sheets/HLA-6037pod.pdf';
const WYOMING = 'https://www.wyoextension.org/agpubs/pubs/B-1144R.pdf';
const COLORADO_MOUNTAINS =
  'https://extension.colostate.edu/gilpin/resource/growing-herbs-at-high-altitude/';
const IOWA_OREGANO =
  'https://yardandgarden.extension.iastate.edu/how-to/all-about-oregano-and-marjoram';

// Where a hardy herb's sources say only to set it out or sow it 'after' (or 'on') the last frost,
// that names 0 and no other date. Missouri marks each herb using this hardy, except rosemary, whose
// record says why it counts.
const AT_LAST_FROST: MethodTiming['outdoor'] = {
  anchor: 'last-frost',
  weeks: { min: 0, ideal: 0, max: 0 },
};

const THYME: Omit<CropTiming, 'cropId'> = {
  // Illinois says it is much easier to grow from divisions or cuttings, and Wyoming to buy
  // transplants.
  defaultMethod: 'plant',
  // ends: Illinois.
  ends: 'stays',
  methods: {
    plant: {
      // min, ideal, max: Oklahoma, Minnesota herbs ('after' frost).
      outdoor: AT_LAST_FROST,
      material: 'bought plants',
    },
    indoors: {
      // min, ideal, max: Oklahoma, Minnesota herbs ('after' frost).
      outdoor: AT_LAST_FROST,
      // min: Minnesota herbs, Oklahoma (6). max: the same two (8). ideal: midpoint.
      weeksIndoors: { min: 6, ideal: 7, max: 8, idealIsMidpoint: true },
    },
    direct: {
      // min, ideal, max: Oklahoma, Missouri ('after' frost).
      outdoor: AT_LAST_FROST,
    },
  },
  // Wyoming, Colorado (mountains).
  minZone: 4,
  sources: [
    OKLAHOMA,
    MINNESOTA_HERBS,
    'https://extension.illinois.edu/herbs/thyme',
    WYOMING,
    COLORADO_MOUNTAINS,
    MISSOURI_HERBS,
  ],
};

export const HERBS: Record<string, CropTiming> = {
  basil: {
    cropId: 'basil',
    // New Hampshire says to start it indoors and set out transplants.
    defaultMethod: 'indoors',
    // ends: Iowa and NC State.
    ends: 'frost',
    methods: {
      indoors: {
        // min: Utah basil, Iowa ('after' frost). ideal: UNH, North Dakota (2 weeks after). max:
        // Oklahoma (one month after, its sowing date).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 4 } },
        // min: Illinois (3). ideal: UNH, Minnesota, Utah, Penn State, Iowa, Mississippi, Oklahoma
        // (6). max: UNH, Minnesota, Oklahoma (8).
        weeksIndoors: { min: 3, ideal: 6, max: 8 },
      },
      direct: {
        // min: Minnesota, Missouri ('after danger' of frost). ideal, max: Oklahoma (one month
        // after).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 4, max: 4 } },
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
      OKLAHOMA,
      MISSOURI_HERBS,
      'https://content.ces.ncsu.edu/winterizing-the-herb-garden',
    ],
  },
  parsley: {
    cropId: 'parsley',
    // New Hampshire says to start it indoors, and NC State that seedlings are easier because
    // germination is slow.
    defaultMethod: 'indoors',
    // ends: NC State.
    ends: 'stays',
    methods: {
      indoors: {
        // min: UNH, North Dakota (3 weeks before). ideal, max: CSU (0 weeks before), NC State,
        // Maryland, Oklahoma ('after' frost, for a hardy crop).
        outdoor: { anchor: 'last-frost', weeks: { min: -3, ideal: 0, max: 0 } },
        // min: Iowa, Minnesota herbs, Oklahoma (6). ideal: Iowa, Minnesota herbs, Mississippi,
        // Oklahoma (8).
        // max: UNH, Mississippi (10).
        weeksIndoors: { min: 6, ideal: 8, max: 10 },
      },
      direct: {
        // min: Oklahoma (4 weeks before). ideal, max: CSU, NC State, Minnesota parsley, Missouri
        // ('after' frost). Also USU planting dates (2 weeks before).
        outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: 0, max: 0 } },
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
      OKLAHOMA,
      MISSOURI_HERBS,
    ],
  },
  cilantro: {
    cropId: 'cilantro',
    // Illinois says its tap root makes it difficult to transplant.
    defaultMethod: 'direct',
    // ends: Illinois, Texas A&M, and California.
    ends: 'picked',
    // Missouri marks it a hardy annual, so 'after' frost below names 0.
    methods: {
      indoors: {
        // min, ideal, max: Utah cilantro, Minnesota herbs, Oklahoma ('after' frost).
        outdoor: AT_LAST_FROST,
        // min: Utah cilantro (4). ideal: Utah cilantro, Minnesota herbs, Oklahoma (6). max:
        // Minnesota herbs, Oklahoma (8).
        weeksIndoors: { min: 4, ideal: 6, max: 8 },
      },
      direct: {
        // min: Oklahoma (4 weeks before). ideal, max: Utah cilantro, Illinois, Washington State,
        // Missouri ('after' frost).
        outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: 0, max: 0 } },
        // first, min: Illinois. ideal: NC State, Wisconsin, Texas A&M, and California. max:
        // Wisconsin.
        // lasts: Toronto Metropolitan.
        picking: { first: { min: 28, ideal: 45, max: 80 }, lasts: { min: 14, ideal: 14, max: 14 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/cilantro-coriander-in-the-garden',
      'https://extension.illinois.edu/herbs/cilantro',
      'https://extension.wsu.edu/king/mg-home/gardening-resources/tip-sheets/tip-sheet-8',
      MINNESOTA_HERBS,
      MISSOURI_HERBS,
      OKLAHOMA,
      'https://aggiehorticulture.tamu.edu/vegetable/wp-content/uploads/sites/10/2011/10/cilantro.pdf',
      'https://escholarship.org/content/qt4wg7n454/qt4wg7n454.pdf?t=p1ze0j',
      'https://stem.plantsforhumanhealth.ncsu.edu/school-gardens/crop-guides/crop-guide-cilantro/',
      'https://hort.extension.wisc.edu/articles/cilantro-coriander-coriandrum-sativum/',
      'https://aggie-horticulture.tamu.edu/vegetable/wp-content/uploads/sites/10/2010/10/E-277_cilantro.pdf',
      'https://torontomu.ca/university-business-services/urban-farm/resources/crop-reference-chart-crop-planning',
    ],
  },
  dill: {
    cropId: 'dill',
    defaultMethod: 'direct',
    // ends: Wisconsin and Utah.
    ends: 'picked',
    methods: {
      direct: {
        // min: Wisconsin, NC State, Illinois, Iowa, Oklahoma (2 weeks before). ideal: the same
        // five (1).
        // max: Minnesota dill, Iowa, Missouri ('after' frost, for a hardy crop).
        // Wisconsin and NC State count from the last hard frost, Illinois and Iowa from the last
        // frost.
        outdoor: { anchor: 'last-frost', weeks: { min: -2, ideal: -1, max: 0 } },
        // first, min and ideal: NC State and Tennessee. max: Utah.
        // lasts: Toronto Metropolitan.
        picking: { first: { min: 40, ideal: 40, max: 56 }, lasts: { min: 14, ideal: 14, max: 14 } },
      },
    },
    sources: [
      'https://hort.extension.wisc.edu/articles/dill/',
      'https://plants.ces.ncsu.edu/plants/anethum-graveolens/',
      'https://extension.illinois.edu/herbs/dill',
      IOWA_DILL_FENNEL,
      'https://extension.umn.edu/vegetables/growing-dill',
      MISSOURI_HERBS,
      OKLAHOMA,
      'https://extension.usu.edu/yardandgarden/research/dill-in-the-garden',
      'https://content.ces.ncsu.edu/central-north-carolina-planting-calendar-for-annual-vegetables-fruits-and-herbs',
      'https://uthort.tennessee.edu/wp-content/uploads/sites/228/2025/01/W436-2025-version.pdf',
      'https://torontomu.ca/university-business-services/urban-farm/resources/crop-reference-chart-crop-planning',
    ],
  },
  marjoram: {
    cropId: 'marjoram',
    // North Dakota starts it indoors. It is a tender perennial grown as an annual, so it has no
    // minZone.
    defaultMethod: 'indoors',
    // ends: Iowa.
    ends: 'frost',
    methods: {
      indoors: {
        // min: Minnesota herbs ('after the danger of frost'). ideal, max: North Dakota (2 weeks
        // after).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 2 } },
        // min: Minnesota herbs, Oklahoma (6). ideal, max: Minnesota herbs, Oklahoma, North
        // Dakota (8, from its sowing and set-out dates).
        weeksIndoors: { min: 6, ideal: 8, max: 8 },
      },
    },
    sources: [
      NDSU_CHART,
      MINNESOTA_HERBS,
      OKLAHOMA,
      'https://yardandgarden.extension.iastate.edu/how-to/all-about-oregano-and-marjoram',
    ],
  },
  // A perennial that colder zones grow as an annual, so it has no minZone.
  fennel: {
    cropId: 'fennel',
    // Iowa and Illinois say it does not transplant well.
    defaultMethod: 'direct',
    // ends: Wisconsin and Iowa.
    ends: 'stays',
    methods: {
      direct: {
        // min, ideal, max: Wisconsin, Illinois, Iowa, Missouri, Oklahoma ('after' frost, for a
        // hardy crop).
        outdoor: AT_LAST_FROST,
      },
    },
    sources: [
      'https://hort.extension.wisc.edu/articles/fennel-foeniculum-vulgare/',
      'https://extension.illinois.edu/herbs/fennel',
      IOWA_DILL_FENNEL,
      MISSOURI_HERBS,
      OKLAHOMA,
    ],
  },
  thyme: { cropId: 'thyme', ...THYME },
  // NC State and Wisconsin give lemon thyme a zone warmer than thyme in general.
  'thyme.lemon': {
    cropId: 'thyme',
    ...THYME,
    minZone: 5,
    sources: [
      ...THYME.sources,
      'https://plants.ces.ncsu.edu/plants/thymus-x-citriodorus/',
      'https://hort.extension.wisc.edu/articles/lemon-scented-plants/',
    ],
  },
  chives: {
    cropId: 'chives',
    // Minnesota says planting rooted clumps is the easiest and most successful way.
    defaultMethod: 'plant',
    // ends: Utah.
    ends: 'stays',
    methods: {
      plant: {
        // min: Oklahoma (6 weeks before). ideal: Oklahoma (4). max: Minnesota chives ('after' frost).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 0 } },
        material: 'divisions',
      },
      indoors: {
        // min, ideal, max: Minnesota herbs, Wisconsin ('after' frost).
        outdoor: AT_LAST_FROST,
        // min: Illinois (4). ideal: Minnesota herbs, Oklahoma, Utah, Illinois (6). max:
        // Mississippi (10).
        weeksIndoors: { min: 4, ideal: 6, max: 10 },
      },
      direct: {
        // min: Oklahoma (6 weeks before). ideal, max: NC State, Missouri ('after' frost).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: 0, max: 0 } },
      },
    },
    // Montana, Wyoming, Cornell. NC State gives garlic chives zone 3 too, so they have no override.
    minZone: 3,
    sources: [
      OKLAHOMA,
      'https://extension.umn.edu/vegetables/growing-chives',
      MINNESOTA_HERBS,
      'https://hort.extension.wisc.edu/articles/chives/',
      'https://plants.ces.ncsu.edu/plants/allium-schoenoprasum/',
      'https://extension.illinois.edu/herbs/chives',
      'https://extension.usu.edu/yardandgarden/research/chives-in-the-garden',
      MISSISSIPPI,
      'https://www.montana.edu/extension/powderriver/documents/vegetablegarden/MT200003AG.pdf',
      WYOMING,
      'https://www.gardening.cornell.edu/homegardening/scene0072.html',
      'https://plants.ces.ncsu.edu/plants/allium-tuberosum/',
      MISSOURI_HERBS,
    ],
  },
  sage: {
    cropId: 'sage',
    // Illinois prefers cuttings, since seed may take years to give a harvest.
    defaultMethod: 'plant',
    // ends: Illinois and Wisconsin.
    ends: 'stays',
    methods: {
      plant: {
        // min, ideal, max: Oklahoma, Minnesota herbs ('after' frost).
        outdoor: AT_LAST_FROST,
        material: 'bought plants',
      },
      indoors: {
        // min, ideal, max: Oklahoma, Minnesota herbs ('after' frost).
        outdoor: AT_LAST_FROST,
        // min: Minnesota herbs, Oklahoma (6). max: the same two (8). ideal: midpoint.
        weeksIndoors: { min: 6, ideal: 7, max: 8, idealIsMidpoint: true },
      },
      direct: {
        // min, ideal, max: Wisconsin ('on the average date of last frost'), Oklahoma, Missouri
        // ('after').
        outdoor: AT_LAST_FROST,
      },
    },
    // NC State, Wisconsin.
    minZone: 4,
    sources: [
      OKLAHOMA,
      MINNESOTA_HERBS,
      'https://hort.extension.wisc.edu/articles/sage-salvia-officinalis/',
      'https://extension.illinois.edu/herbs/sage',
      'https://plants.ces.ncsu.edu/plants/salvia-officinalis/',
      MISSOURI_HERBS,
    ],
  },
  mint: {
    cropId: 'mint',
    // Utah says to buy established plants for a particular kind, since seed often isn't true to type.
    defaultMethod: 'plant',
    // ends: Utah.
    ends: 'stays',
    methods: {
      plant: {
        // min, ideal, max: Oklahoma, Minnesota herbs ('after' frost).
        outdoor: AT_LAST_FROST,
        material: 'bought plants',
      },
    },
    // Wyoming (mints), NC State (spearmint). Peppermint and chocolate mint take it too: Colorado's
    // mountain guide says 3 for them, and NC State 5 for peppermint.
    minZone: 4,
    sources: [
      OKLAHOMA,
      MINNESOTA_HERBS,
      'https://extension.usu.edu/yardandgarden/research/mint-in-the-garden',
      WYOMING,
      'https://plants.ces.ncsu.edu/plants/mentha-spicata/',
      'https://plants.ces.ncsu.edu/plants/mentha-x-piperita/',
      COLORADO_MOUNTAINS,
      MISSOURI_HERBS,
    ],
  },
  // Missouri marks rosemary tender, and others call it a tender perennial, which is about winter.
  // NC State tags it frost tolerant, California says it survives 15 F, and Arizona puts its damage
  // under 25 F, so it counts as frost-hardy: 'after' frost below names 0. Colder zones grow it as an
  // annual (Colorado's mountain guide), so it has no minZone.
  rosemary: {
    cropId: 'rosemary',
    // NC State and Illinois say cuttings do better than seed, which is slow to germinate.
    defaultMethod: 'plant',
    // ends: Tennessee and NC State.
    ends: 'stays',
    methods: {
      plant: {
        // min, ideal, max: Oklahoma, Minnesota herbs ('after' frost).
        outdoor: AT_LAST_FROST,
        material: 'bought plants',
      },
      indoors: {
        // min, ideal, max: Oklahoma, Minnesota herbs ('after' frost).
        outdoor: AT_LAST_FROST,
        // min: Minnesota herbs, Oklahoma (6). ideal: Minnesota herbs, Oklahoma (8). max:
        // California (10).
        weeksIndoors: { min: 6, ideal: 8, max: 10 },
      },
    },
    sources: [
      OKLAHOMA,
      MINNESOTA_HERBS,
      'https://ipm.ucanr.edu/home-and-landscape/cultural-tips-for-growing-rosemary/',
      'https://plants.ces.ncsu.edu/plants/salvia-rosmarinus/',
      'https://extension.arizona.edu/sites/extension.arizona.edu/files/attachment/HerbCareReference_0.pdf',
      'https://extension.arizona.edu/sites/default/files/2024-10/Rosemary_0.pdf',
      'https://extension.illinois.edu/herbs/rosemary',
      COLORADO_MOUNTAINS,
      MISSOURI_HERBS,
      'https://uthort.tennessee.edu/wp-content/uploads/sites/228/2025/01/W436-2025-version.pdf',
      'https://content.ces.ncsu.edu/winterizing-the-herb-garden',
    ],
  },
  tarragon: {
    cropId: 'tarragon',
    // Utah says French tarragon hardly sets seed, so it comes from cuttings or divisions.
    defaultMethod: 'plant',
    // ends: Utah.
    ends: 'stays',
    methods: {
      plant: {
        // min, ideal, max: Utah, Oklahoma, Minnesota herbs ('after' frost).
        outdoor: AT_LAST_FROST,
        material: 'bought plants',
      },
    },
    // Utah and Wyoming (both for French tarragon), Colorado (mountains).
    minZone: 4,
    sources: [
      'https://extension.usu.edu/yardandgarden/research/french-tarragon-in-the-garden',
      OKLAHOMA,
      MINNESOTA_HERBS,
      WYOMING,
      COLORADO_MOUNTAINS,
      MISSOURI_HERBS,
    ],
  },
  lavender: {
    cropId: 'lavender',
    // Illinois says it is best started from cuttings: seed is slow, and many kinds don't come true.
    defaultMethod: 'plant',
    // ends: Utah and Tennessee.
    ends: 'stays',
    methods: {
      plant: {
        // min, ideal, max: Utah, Oklahoma, Minnesota herbs ('after' frost).
        outdoor: AT_LAST_FROST,
        material: 'bought plants',
      },
    },
    // English lavender: NC State, Iowa, Utah.
    minZone: 5,
    sources: [
      'https://extension.usu.edu/yardandgarden/research/english-lavender-in-the-garden',
      OKLAHOMA,
      MINNESOTA_HERBS,
      'https://extension.illinois.edu/herbs/lavender',
      'https://plants.ces.ncsu.edu/plants/lavandula-angustifolia/',
      'https://yardandgarden.extension.iastate.edu/how-to/growing-lavender-iowa',
      MISSOURI_HERBS,
      'https://uthort.tennessee.edu/wp-content/uploads/sites/228/2025/01/W436-2025-version.pdf',
    ],
  },
  oregano: {
    cropId: 'oregano',
    // Illinois suggests plants grown from cuttings, as seedlings often aren't true to type.
    defaultMethod: 'plant',
    // ends: Iowa.
    ends: 'stays',
    methods: {
      plant: {
        // min, ideal, max: Oklahoma, Minnesota herbs ('after' frost).
        outdoor: AT_LAST_FROST,
        material: 'bought plants',
      },
      indoors: {
        // min, ideal: Minnesota herbs, Oklahoma ('after' frost). max: North Dakota (2 weeks after).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 0, max: 2 } },
        // min: Minnesota herbs, Oklahoma (6). ideal, max: Minnesota herbs, Oklahoma, North Dakota
        // (8, from its sowing and set-out dates).
        weeksIndoors: { min: 6, ideal: 8, max: 8 },
      },
      direct: {
        // min, ideal, max: Iowa, Missouri ('after' frost).
        outdoor: AT_LAST_FROST,
      },
    },
    // NC State, Iowa.
    minZone: 4,
    sources: [
      OKLAHOMA,
      MINNESOTA_HERBS,
      NDSU_CHART,
      IOWA_OREGANO,
      'https://extension.illinois.edu/herbs/oregano',
      'https://plants.ces.ncsu.edu/plants/origanum-vulgare/',
      MISSOURI_HERBS,
    ],
  },
};
