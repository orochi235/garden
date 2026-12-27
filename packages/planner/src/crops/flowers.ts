import type { CropTiming, MethodTiming } from '../types';

// Clemson and Minnesota give African marigold longer indoors than French, but eric has no African
// cultivar, so none of the four has an override. All four are annuals, so none has a minZone.
// Marigold, sunflower, and zinnia are frost-tender, so 'after danger of frost' below is only a
// min of 0.

const NDSU_CHART = 'https://www.library.nd.gov/statedocs/NDSUExtensionService/h1139.pdf';
const OREGON =
  'https://extension.oregonstate.edu/catalog/pub/eastern-oregon-seed-starting-schedule';
const IOWA_GERMINATION =
  'https://yardandgarden.extension.iastate.edu/how-to/germination-requirements-annuals-and-vegetables';
const UC_NAPA = 'https://ucanr.edu/sites/default/files/2021-07/153425.pdf';
const UGA_SEED = 'https://fieldreport.caes.uga.edu/publications/B1432/';
const SOUTH_DAKOTA = 'https://extension.sdstate.edu/basics-seed-starting-flowers-and-vegetables';
const MISSOURI_SEED = 'https://extension.missouri.edu/publications/g6570';
const WISCONSIN_NASTURTIUM =
  'https://hort.extension.wisc.edu/articles/nasturtium-tropaeolum-majus/';

// For sowing marigold, sunflower, and zinnia, extension pages give no number after last frost, so
// the max is a seed company's, Botanical Interests, which says 1 to 2 weeks after. Colorado
// (marigold and zinnia) and Utah (sunflower) sow before last frost, each alone against pages that
// say after it, so their dates are left out.
const SOW_WHEN_WARM: MethodTiming['outdoor'] = {
  anchor: 'last-frost',
  weeks: { min: 0, ideal: 1, max: 2, idealIsMidpoint: true },
};

export const FLOWERS: Record<string, CropTiming> = {
  // Tagetes, French and African.
  marigold: {
    cropId: 'marigold',
    // Iowa says most gardeners set out plants.
    defaultMethod: 'indoors',
    // ends: Minnesota, Clemson, and Penn State.
    ends: 'frost',
    methods: {
      indoors: {
        // min: Minnesota, Wisconsin, Iowa, Clemson ('after' frost). ideal: Oregon (2 weeks after).
        // max: North Dakota (3 weeks after).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 3 } },
        // min: Clemson (4). ideal: Iowa, Wisconsin, South Dakota, Missouri, Georgia (8). max:
        // Missouri (12).
        weeksIndoors: { min: 4, ideal: 8, max: 12 },
      },
      direct: {
        // min: Iowa, Clemson ('after' frost). max: Botanical Interests. ideal: midpoint.
        outdoor: SOW_WHEN_WARM,
      },
    },
    sources: [
      'https://yardandgarden.extension.iastate.edu/faq/when-can-i-plant-marigolds-outdoors',
      'https://yardandgarden.extension.iastate.edu/faq/when-should-i-sow-marigold-seeds-indoors',
      'https://extension.umn.edu/flowers/marigolds',
      'https://hort.extension.wisc.edu/articles/marigold/',
      'https://hgic.clemson.edu/factsheet/marigold/',
      OREGON,
      NDSU_CHART,
      SOUTH_DAKOTA,
      MISSOURI_SEED,
      UGA_SEED,
      'https://extension.colostate.edu/resource/growing-annual-plants-from-seed/',
      'https://www.botanicalinterests.com/blogs/learn/marigold-sow-and-grow-guide',
      // Frost class: Penn State lists marigold among its tender annuals.
      'https://extension.psu.edu/how-hardy-are-your-annuals',
    ],
  },
  // Counts as frost-hardy: Iowa lists it among cool-season annuals, many of which take a light
  // frost, and Iowa and Colorado sow it before last frost. Georgia marks it tender.
  nasturtium: {
    cropId: 'nasturtium',
    // Illinois says it does not transplant well.
    defaultMethod: 'direct',
    // ends: Wisconsin.
    ends: 'frost',
    methods: {
      indoors: {
        // min: California ('after danger' of frost). ideal, max: Oregon (1 week after).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 1, max: 1 } },
        // min: Oregon (4). ideal, max: Iowa, Minnesota, California (6).
        weeksIndoors: { min: 4, ideal: 6, max: 6 },
      },
      direct: {
        // min: Iowa (4 weeks before). ideal, max: Illinois, Wisconsin, Oklahoma, Cornell ('after'
        // frost).
        outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: 0, max: 0 } },
      },
    },
    sources: [
      'https://yardandgarden.extension.iastate.edu/how-to/direct-seeding-vegetables-and-annuals-preparation-and-care',
      'https://yardandgarden.extension.iastate.edu/how-to/growing-cool-season-annuals',
      'https://extension.colostate.edu/resource/how-to-grow-harvest-and-eat-12-tasty-edible-annual-flowers-in-colorado/',
      'https://fieldreport.caes.uga.edu/publications/B954/flowering-annuals-for-georgia-gardens/',
      'https://extension.illinois.edu/herbs/nasturtium',
      WISCONSIN_NASTURTIUM,
      'https://pods.okstate.edu/fact-sheets/HLA-6037pod.pdf',
      'https://www.gardening.cornell.edu/homegardening/scenef484.html',
      UC_NAPA,
      OREGON,
      IOWA_GERMINATION,
      'https://extension.umn.edu/planting-and-growing-guides/starting-seeds-indoors',
    ],
  },
  sunflower: {
    cropId: 'sunflower',
    // Utah recommends direct seeding, as sunflowers are sensitive to root disturbance.
    defaultMethod: 'direct',
    // ends: NC State, North Dakota, and Burpee.
    ends: 'picked',
    frostTender: true,
    methods: {
      indoors: {
        // min: Utah ('after the danger of freezing'). ideal: Oregon (1 week after). max: Botanical
        // Interests (2 weeks after, its latest sowing date: still time to sow is time to set out).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 1, max: 2 } },
        // min: Utah (2). ideal: Utah, Iowa, Oregon (3). max: California (6).
        weeksIndoors: { min: 2, ideal: 3, max: 6 },
        // Days to the first flower and of flowering, for kinds with one stem. Branching kinds go on
        // for longer.
        // first, min: Utah. max: Utah. ideal: midpoint.
        // lasts, min: Johnny’s. max: Burpee. ideal: midpoint.
        picking: {
          first: { min: 50, ideal: 55, max: 60, idealIsMidpoint: true },
          lasts: { min: 14, ideal: 28, max: 42, idealIsMidpoint: true },
        },
      },
      direct: {
        // min: Minnesota, North Carolina ('after' frost). max: Botanical Interests. ideal:
        // midpoint.
        outdoor: SOW_WHEN_WARM,
        // first, min: Utah and North Dakota. ideal: Utah and North Dakota. max: Utah.
        // lasts, min: Johnny’s. max: Burpee. ideal: midpoint.
        picking: {
          first: { min: 50, ideal: 60, max: 95 },
          lasts: { min: 14, ideal: 28, max: 42, idealIsMidpoint: true },
        },
      },
    },
    sources: [
      'https://extension.usu.edu/productionhort/research/sunflower-cut-flower-production-in-utah',
      'https://extension.umn.edu/flowers/sunflowers',
      'https://plants.ces.ncsu.edu/plants/helianthus-annuus/',
      IOWA_GERMINATION,
      OREGON,
      UC_NAPA,
      'https://www.botanicalinterests.com/blogs/learn/sunflower-sow-and-grow-guide',
      'https://www.ag.ndsu.edu/news/newsreleases/2024/february/dakota-gardener-grow-a-bouquet-in-60-days',
      'https://www.burpee.com/blogs/ornamental-gardening/encyclopedia__sunflower-article',
      'https://www.johnnyseeds.com/growers-library/flowers/flower-farming/3-easy-productive-cut-flowers.html',
    ],
  },
  zinnia: {
    cropId: 'zinnia',
    // North Carolina says to sow it directly in the ground.
    defaultMethod: 'direct',
    // ends: Wisconsin, NC State, and Penn State.
    ends: 'frost',
    methods: {
      indoors: {
        // min, ideal: Illinois ('on or a few weeks after' the frost-free date), Georgia ('by the
        // time of' last frost).
        // max: Botanical Interests (2 weeks after, its latest sowing date: still time to sow is
        // time to set out).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 0, max: 2 } },
        // min: Minnesota (3). ideal: Minnesota, California, Georgia (6). max: Missouri (9).
        weeksIndoors: { min: 3, ideal: 6, max: 9 },
      },
      direct: {
        // min: North Carolina, Wisconsin ('after' frost). max: Botanical Interests. ideal:
        // midpoint.
        outdoor: SOW_WHEN_WARM,
      },
    },
    sources: [
      'https://plants.ces.ncsu.edu/plants/zinnia-elegans/',
      'https://hort.extension.wisc.edu/articles/zinnia/',
      'https://extension.illinois.edu/flowers/annuals',
      UGA_SEED,
      'https://extension.umn.edu/flowers/zinnia',
      'https://extension.umn.edu/planting-and-growing-guides/starting-seeds-indoors',
      UC_NAPA,
      MISSOURI_SEED,
      'https://extension.colostate.edu/resource/growing-annual-plants-from-seed/',
      'https://www.botanicalinterests.com/blogs/learn/zinnia-sow-and-grow-guide',
      'https://extension.psu.edu/how-hardy-are-your-annuals',
    ],
  },
};
