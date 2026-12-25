import type { CropTiming } from '../types';

// A method holds one outdoor window, so a crop planted in spring and fall records only the spring
// one. Brussels sprouts records the fall one, which is the harvest its sources recommend.

const UNH =
  'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet';
const USU_DATES =
  'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah';
const CSU = 'https://extension.colostate.edu/resource/vegetable-planting-guide/';
const CSU_MOUNTAIN =
  'https://extension.colostate.edu/resource/vegetable-gardening-in-the-mountains/';
const COLORADO_GUIDE =
  'https://growgive.extension.colostate.edu/wp-content/uploads/sites/63/2021/01/Colorado-Vegetable-Guide-2.1.pdf';
const PURDUE =
  'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html';
const ILLINOIS_2017 =
  'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates';
const ILLINOIS_2019 =
  'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow';
const MONTANA =
  'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container';
const MISSISSIPPI = 'https://extension.msstate.edu/sites/default/files/publications/P3616_web.pdf';
const UCONN = 'https://homegarden.cahnr.uconn.edu/factsheets/brassicas-brassicaceae-family/';
const IOWA =
  'https://yardandgarden.extension.iastate.edu/how-to/germination-requirements-annuals-and-vegetables';
const CORNELL_ONIONS = 'https://www.gardening.cornell.edu/homegardening/scene4983.html';
const MARYLAND_ONIONS = 'https://extension.umd.edu/resource/growing-onions-home-garden';
const VIRGINIA_TECH_ONIONS =
  'https://www.pubs.ext.vt.edu/content/dam/pubs_ext_vt_edu/426/426-411/SPES-788.pdf';
const PENN_STATE_TRANSPLANTS =
  'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-transplanting-guide/@@download/file/Vegetable-Transplanting-Guide.pdf';
const OREGON_SCHEDULE =
  'https://extension.oregonstate.edu/catalog/pub/eastern-oregon-seed-starting-schedule';
const NDSU_CHART = 'https://www.library.nd.gov/statedocs/NDSUExtensionService/h1139.pdf';
const UMN_SEED_STARTING =
  'https://extension.umn.edu/planting-and-growing-guides/starting-seeds-indoors';
const PENN_STATE_SEEDS =
  'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-seed-planting-guide/@@download/file/Vegetable-Seed-Planting-Guide.pdf';

export const VEGETABLES: Record<string, CropTiming> = {
  garlic: {
    cropId: 'garlic',
    defaultMethod: 'plant',
    methods: {
      plant: {
        // min: Rutgers ('three to eight weeks before the first frost'). max: UMN ('one or two weeks
        // after'), UW.
        // ideal: UMN, UW ('one or two weeks after'). The midpoint, -3, is outside what they give.
        outdoor: {
          anchor: 'first-frost',
          weeks: { min: -8, ideal: 1, max: 2 },
        },
        material: 'cloves',
      },
    },
    sources: [
      'https://extension.rutgers.edu/fs1233',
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
        // ideal: Illinois and OSU (4 weeks before). Their ranges alone would give the midpoint.
        // Penn State's single date (April 1, with frost May 1) is why 4 weeks replaced it.
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: -3 } },
        material: 'crowns',
      },
    },
    // Montana State ('most cultivars of asparagus are hardy to USDA Zone 3').
    minZone: 3,
    sources: [
      ILLINOIS_2019,
      'https://extension.oregonstate.edu/news/growing-asparagus-takes-patience-rewards-gardeners-years',
      'https://www.montana.edu/extension/powderriver/documents/vegetablegarden/MT198365AG.pdf',
      PENN_STATE_TRANSPLANTS,
    ],
  },
  broccoli: {
    cropId: 'broccoli',
    // Illinois recommends transplants for spring, CSU says they are typical, and Wisconsin says to
    // use them.
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: Purdue, Montana (6 weeks before). ideal: UNH, CSU, Purdue, Illinois 2017, UConn (4).
        // max: Illinois 2017 (April 10, with frost April 22: 12 days).
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -6, ideal: -4, max: -12 / 7 },
        },
        // min: UNH, Cornell, UConn, Iowa (4). max: Montana, Mississippi, Clemson (8). ideal: 6,
        // named by UNH, USU, Cornell, UConn, Iowa, Montana, Mississippi, Clemson, and Oregon.
        weeksIndoors: { min: 4, ideal: 6, max: 8 },
      },
      direct: {
        // min: Illinois 2017 (March 25: 28 days before). ideal: USU broccoli, Wisconsin (3).
        // max: Illinois 2017 (12 days before).
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -4, ideal: -3, max: -12 / 7 },
        },
      },
    },
    sources: [
      UNH,
      'https://extension.usu.edu/yardandgarden/research/broccoli-in-the-garden',
      CSU,
      PURDUE,
      ILLINOIS_2017,
      'https://extension.illinois.edu/gardening/broccoli',
      'https://hort.extension.wisc.edu/files/2023/12/A3905-05.pdf',
      MONTANA,
      MISSISSIPPI,
      UCONN,
      IOWA,
      'https://hgic.clemson.edu/factsheet/broccoli/',
      'https://www.gardening.cornell.edu/homegardening/scene91d8.html',
      OREGON_SCHEDULE,
    ],
  },
  cabbage: {
    cropId: 'cabbage',
    // Minnesota says to start spring cabbage indoors, and CSU says transplants are typical.
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: Purdue, Montana (6 weeks before). ideal: UNH, CSU, Purdue, UConn (4). max: USU
        // cabbage, CSU (2).
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -6, ideal: -4, max: -2 },
        },
        // min: UNH, Cornell, UMN, UConn, Iowa (4). max: Montana, Mississippi (8). ideal: 6, named by
        // UNH, USU, Cornell, UMN, UConn, Iowa, Montana, Mississippi, and Oregon.
        weeksIndoors: { min: 4, ideal: 6, max: 8 },
      },
      direct: {
        // min: Illinois 2019 (6 weeks before). ideal: CSU mountain guide, Illinois 2019 (4).
        // max: USU cabbage (2).
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -6, ideal: -4, max: -2 },
        },
      },
    },
    sources: [
      UNH,
      'https://extension.usu.edu/yardandgarden/research/cabbage-in-the-garden',
      CSU,
      CSU_MOUNTAIN,
      PURDUE,
      ILLINOIS_2019,
      MONTANA,
      MISSISSIPPI,
      UCONN,
      IOWA,
      'https://extension.umn.edu/vegetables/growing-cabbage',
      'https://www.gardening.cornell.edu/homegardening/scene5fdd.html',
      OREGON_SCHEDULE,
    ],
  },
  // Chinese cabbage is a different plant from head cabbage, and cold makes it bolt.
  'cabbage.napa': {
    cropId: 'cabbage',
    // Cornell and Montana say to start spring transplants.
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: Montana (6 weeks before). ideal, max: Cornell ('after last frost'), Montana ('to
        // frost'). Cornell's page warns that cold makes spring plants bolt.
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: 0, max: 0 } },
        // min, ideal: Montana, Cornell, Mississippi (4). max: Penn State (8).
        weeksIndoors: { min: 4, ideal: 4, max: 8 },
      },
      direct: {
        // min: Montana (6 weeks before). ideal, max: Cornell ('after last frost'), Montana.
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: 0, max: 0 } },
      },
    },
    sources: [
      MONTANA,
      MISSISSIPPI,
      'https://www.gardening.cornell.edu/homegardening/scene5290.html',
      PENN_STATE_TRANSPLANTS,
    ],
  },
  cauliflower: {
    cropId: 'cauliflower',
    // Illinois says it is best started from transplants, and CSU says they are typical.
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: Purdue, UConn (4 weeks before). ideal: UNH, USU cauliflower, USU planting dates,
        // CSU, CSU mountain guide, Purdue, Illinois cauliflower (2). max: Illinois 2017 (April 25,
        // with frost April 22: 3 days).
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -4, ideal: -2, max: 3 / 7 },
        },
        // min: UNH, Cornell, UConn, Iowa, Colorado vegetable guide, Montana (4). max: Mississippi,
        // Clemson (8). ideal: 6, named by UNH, USU, Cornell, UConn, Iowa, Mississippi, and Clemson.
        weeksIndoors: { min: 4, ideal: 6, max: 8 },
      },
      direct: {
        // min: Penn State (April 3, with frost May 1: 4 weeks before). ideal: Illinois 2017
        // (April 10, with frost April 22: 12 days before), the named date nearest the midpoint.
        // max: Illinois 2017 (3 days after).
        outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: -12 / 7, max: 3 / 7 } },
      },
    },
    sources: [
      UNH,
      'https://extension.usu.edu/yardandgarden/research/cauliflower-in-the-garden',
      USU_DATES,
      CSU,
      CSU_MOUNTAIN,
      COLORADO_GUIDE,
      PURDUE,
      ILLINOIS_2017,
      'https://extension.illinois.edu/gardening/cauliflower',
      MONTANA,
      MISSISSIPPI,
      UCONN,
      IOWA,
      'https://hgic.clemson.edu/factsheet/cauliflower/',
      'https://www.gardening.cornell.edu/homegardening/scene595b.html',
      PENN_STATE_SEEDS,
    ],
  },
  'brussels-sprouts': {
    cropId: 'brussels-sprouts',
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // A fall crop, so counted from first frost: USU, Minnesota, Cornell, and Illinois grow it
        // for fall harvest. min: Illinois, Maryland, Kansas (100 days before). ideal: the same three
        // (90 days before), nearer the midpoint than 100. max: Wisconsin (sow outdoors 10 to 12
        // weeks before, and where there's still time to sow there's time to set out plants).
        outdoor: {
          anchor: 'first-frost',
          weeks: { min: -100 / 7, ideal: -90 / 7, max: -70 / 7 },
        },
        // min: UNH, UConn, Iowa, Illinois, Maryland, Kansas (4). max: Montana, Mississippi, Colorado
        // vegetable guide, Iowa, Nebraska (8). ideal: 6, named by UNH, UConn, Iowa, Montana,
        // Mississippi, Colorado vegetable guide, Oregon, Maryland, Kansas, USU, and Nebraska.
        weeksIndoors: { min: 4, ideal: 6, max: 8 },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/brussel-sprouts-in-the-garden',
      'https://extension.umn.edu/vegetables/growing-brussels-sprouts',
      'https://www.gardening.cornell.edu/homegardening/scene2520.html',
      'https://extension.illinois.edu/gardening/brussels-sprouts',
      'https://extension.umd.edu/resource/growing-brussels-sprouts-home-garden',
      'https://bookstore.ksre.ksu.edu/pubs/kansas-garden-guide_S51.pdf',
      'https://hort.extension.wisc.edu/files/2020/01/A3684.pdf',
      UNH,
      UCONN,
      IOWA,
      'https://yardandgarden.extension.iastate.edu/how-to/fall-planting-vegetables',
      MONTANA,
      MISSISSIPPI,
      COLORADO_GUIDE,
      OREGON_SCHEDULE,
      'https://lancaster.unl.edu/vegetable-gardening-summer-fall/',
    ],
  },
  kohlrabi: {
    cropId: 'kohlrabi',
    // Minnesota and Cornell lead with direct sowing.
    defaultMethod: 'direct',
    methods: {
      indoors: {
        // min: Purdue (6 weeks before). ideal: UNH, CSU, Purdue, UConn (4). max: Montana (2 weeks
        // after).
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -6, ideal: -4, max: 2 },
        },
        // min: UNH, UMN, Mississippi, UConn (4). max: Montana (8). ideal: midpoint, since all give
        // ranges.
        weeksIndoors: { min: 4, ideal: 6, max: 8, idealIsMidpoint: true },
      },
      direct: {
        // min: Purdue (6 weeks before). ideal: Purdue, CSU, CSU mountain guide, Cornell (4). As
        // many institutions name 2 weeks before, the midpoint, but Cornell's own page decides it:
        // it warns that freezing makes kohlrabi bolt and still sows a month before last frost.
        // max: Montana (2 weeks after).
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -6, ideal: -4, max: 2 },
        },
      },
    },
    sources: [
      UNH,
      CSU,
      CSU_MOUNTAIN,
      PURDUE,
      MONTANA,
      MISSISSIPPI,
      UCONN,
      'https://extension.umn.edu/vegetables/growing-kohlrabi',
      'https://www.gardening.cornell.edu/homegardening/scene1357.html',
    ],
  },
  celery: {
    cropId: 'celery',
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: Purdue (4 weeks before). ideal: Purdue, Cornell (2). max: USU planting dates (on
        // the frost date).
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -4, ideal: -2, max: 0 },
        },
        // min: Mississippi (8). max: Minnesota's seed-starting table (13). ideal: 10, named by UNH,
        // Montana, Iowa, and Mississippi.
        weeksIndoors: { min: 8, ideal: 10, max: 13 },
      },
    },
    sources: [
      UNH,
      USU_DATES,
      PURDUE,
      MONTANA,
      MISSISSIPPI,
      IOWA,
      'https://www.gardening.cornell.edu/homegardening/sceneb528.html',
      UMN_SEED_STARTING,
    ],
  },
  // No minZone: it is often grown as an annual, which a zone limit would flag as not hardy.
  artichoke: {
    cropId: 'artichoke',
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: USU artichoke (4 weeks before). max: Virginia Tech (the frost date). ideal:
        // midpoint.
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -4, ideal: -2, max: 0, idealIsMidpoint: true },
        },
        // min: Virginia Tech (6). max: USU artichoke (its '2-3 months' read as 8 to 12 weeks).
        // ideal: midpoint.
        weeksIndoors: { min: 6, ideal: 9, max: 12, idealIsMidpoint: true },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/artichoke-in-the-garden',
      'https://vtechworks.lib.vt.edu/server/api/core/bitstreams/bbdb933c-3d6e-49f0-94fc-28c141601776/content',
    ],
  },
  rhubarb: {
    cropId: 'rhubarb',
    defaultMethod: 'plant',
    methods: {
      plant: {
        // min: Purdue, Illinois 2019 (6 weeks before). ideal: Purdue, Illinois 2019, Illinois 2017
        // (4). max: Illinois 2017 (April 10, with frost April 22: 12 days).
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -6, ideal: -4, max: -12 / 7 },
        },
        material: 'crowns',
      },
    },
    // Cornell ('3 to 8').
    minZone: 3,
    sources: [
      PURDUE,
      ILLINOIS_2017,
      ILLINOIS_2019,
      'https://www.gardening.cornell.edu/homegardening/scenec4d4.html',
    ],
  },
  onion: {
    cropId: 'onion',
    // Maryland says transplants give most gardeners the best results, Illinois says they most
    // regularly give large bulbs, and Wisconsin prefers them to sets. Sets are easier, but several
    // sources warn that they bolt.
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: Purdue, Kentucky (6 weeks before). ideal: UNH, Purdue, CSU, Illinois 2017,
        // Wisconsin, Kentucky, Cornell (4). max: Montana (2 weeks after).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 2 } },
        // min: Montana (4). max: Minnesota, Mississippi (12). ideal: 8, named by UNH, Maryland,
        // USU, UConn, Iowa, Montana, and Virginia Tech.
        weeksIndoors: { min: 4, ideal: 8, max: 12 },
      },
      direct: {
        // min: Purdue, Kentucky (6 weeks before). ideal: Purdue, Illinois 2017, CSU, Kentucky (4).
        // max: Montana (2 weeks after).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 2 } },
      },
      plant: {
        // min: Purdue, Illinois 2019, Kentucky (6 weeks before). ideal: Cornell, Purdue, Illinois
        // 2019, CSU, Kentucky, Illinois 2017 (4). max: Montana (2 weeks after).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 2 } },
        material: 'sets',
      },
    },
    sources: [
      UNH,
      'https://extension.usu.edu/yardandgarden/research/onions-in-the-garden',
      CSU,
      PURDUE,
      ILLINOIS_2017,
      ILLINOIS_2019,
      'https://extension.illinois.edu/gardening/onion',
      MONTANA,
      MISSISSIPPI,
      IOWA,
      CORNELL_ONIONS,
      MARYLAND_ONIONS,
      VIRGINIA_TECH_ONIONS,
      'https://extension.umn.edu/vegetables/growing-onions',
      'https://homegarden.cahnr.uconn.edu/factsheets/onions/',
      'https://publications.ca.uky.edu/sites/publications.ca.uky.edu/files/NEP245.pdf',
      'https://hort.extension.wisc.edu/files/2023/10/A3785-Growing-Onions-Garlic-Leeks-and-Other-Alliums-in-Wisconsin-KA-Delahaut-and-AC-Newenhouse.pdf',
    ],
  },
  shallot: {
    cropId: 'shallot',
    // USU says they are generally planted as sets.
    defaultMethod: 'plant',
    methods: {
      plant: {
        // No extension page numbers a date for sets, so these are seed companies.
        // min: Burpee, Harris (6 weeks before). ideal: Burpee, Harris (4). max: Harris (2).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: -2 } },
        material: 'sets',
      },
      direct: {
        // min: Cornell (4 weeks before). max: Cornell (2). ideal: midpoint.
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -4, ideal: -3, max: -2, idealIsMidpoint: true },
        },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/shallots-in-the-garden',
      'https://www.gardening.cornell.edu/homegardening/scene83de.html',
      'https://www.burpee.com/garden-guide/edible-gardening/vegetables/growing-shallots_article10714',
      'https://www.harrisseeds.com/collections/shallot-sets',
    ],
  },
  leek: {
    cropId: 'leek',
    // Minnesota and Wisconsin say to start leeks indoors and transplant them.
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: Purdue (6 weeks before). ideal: UNH, Purdue, Wisconsin (4). max: Cornell (on the
        // frost date).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 0 } },
        // min: USU (6). max: UNH, Mississippi, Oregon (10). ideal: 8, named by USU, UNH,
        // Mississippi, and North Dakota.
        weeksIndoors: { min: 6, ideal: 8, max: 10 },
      },
      direct: {
        // min: Cornell (4 weeks before). ideal, max: Penn State (April 10, with frost May 1: 3
        // weeks before), the later of two equally named dates.
        outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: -3, max: -3 } },
      },
    },
    sources: [
      UNH,
      'https://extension.usu.edu/yardandgarden/research/leeks-in-the-garden',
      PURDUE,
      MISSISSIPPI,
      PENN_STATE_SEEDS,
      NDSU_CHART,
      OREGON_SCHEDULE,
      'https://www.gardening.cornell.edu/homegardening/scene43f8.html',
      'https://extension.umn.edu/vegetables/growing-leeks',
      'https://hort.extension.wisc.edu/files/2023/10/A3785-Growing-Onions-Garlic-Leeks-and-Other-Alliums-in-Wisconsin-KA-Delahaut-and-AC-Newenhouse.pdf',
    ],
  },
  scallion: {
    cropId: 'scallion',
    // Minnesota and Cornell both describe direct sowing, and Cornell says it suits scallions.
    defaultMethod: 'direct',
    methods: {
      indoors: {
        // min: Cornell, CSU (4 weeks before). max: Cornell, CSU (2). ideal: midpoint.
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -4, ideal: -3, max: -2, idealIsMidpoint: true },
        },
        // min: Minnesota (4). ideal: 8, named by Maryland, Virginia Tech, and Oregon State.
        // max: Oregon State (10).
        weeksIndoors: { min: 4, ideal: 8, max: 10 },
      },
      direct: {
        // min: CSU (4 weeks before). ideal, max: CSU, Penn State's bunching onion (April 17, with
        // frost May 1: 2 weeks before).
        outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: -2, max: -2 } },
      },
    },
    sources: [
      'https://extension.umn.edu/vegetables/growing-scallions-home-gardens',
      CORNELL_ONIONS,
      MARYLAND_ONIONS,
      VIRGINIA_TECH_ONIONS,
      'https://extension.oregonstate.edu/es/imported-publication/onions-bunching',
      CSU,
      PENN_STATE_SEEDS,
    ],
  },
  // Florence fennel. No extension page found numbers a spring date, and some prefer a midsummer
  // sowing for fall, so every outdoor number after the frost date comes from a seed company.
  'fennel-bulb': {
    cropId: 'fennel-bulb',
    // USU says it is best to direct seed it.
    defaultMethod: 'direct',
    methods: {
      indoors: {
        // min, ideal, max: West Coast Seeds (4 weeks after).
        outdoor: { anchor: 'last-frost', weeks: { min: 4, ideal: 4, max: 4 } },
        // min, max: Mississippi ('6-8 weeks old'). ideal: 8, which West Coast Seeds' two dates give
        // (sow 4 weeks before last frost, set out 4 weeks after), so sowing matches Utah and Wisconsin.
        weeksIndoors: { min: 6, ideal: 8, max: 8 },
      },
      direct: {
        // min: Wisconsin ('after the last frost'). ideal: Botanical Interests, for cool summers
        // ('1 to 2 weeks after'). max: West Coast Seeds (4 weeks after).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 4 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/fennel-in-the-garden',
      'https://hort.extension.wisc.edu/articles/fennel-foeniculum-vulgare/',
      MISSISSIPPI,
      'https://www.botanicalinterests.com/products/finocchio-fennel-seeds',
      'https://www.westcoastseeds.com/blogs/wcs-academy/grow-florence-fennel',
    ],
  },
  corn: {
    cropId: 'corn',
    // Purdue says sweet corn is typically direct-seeded.
    defaultMethod: 'direct',
    methods: {
      indoors: {
        // min: USU sweet corn, Montana (the frost date). ideal: Oregon (1 week after), the named
        // date nearest the midpoint. max: Penn State (May 25, with frost May 1: 24 days).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 1, max: 24 / 7 } },
        // min, ideal, max: Montana, Oregon (4).
        weeksIndoors: { min: 4, ideal: 4, max: 4 },
      },
      direct: {
        // min, ideal: USU planting dates, CSU, Illinois, Montana (the frost date). max: Penn State
        // (24 days after). Maine's 1 week before is the only numbered date before frost, so it is
        // left out: Illinois's unnumbered 'just before' doesn't make a second.
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 0, max: 24 / 7 } },
      },
    },
    sources: [
      USU_DATES,
      'https://extension.usu.edu/yardandgarden/research/sweet-corn-in-the-garden',
      CSU,
      PURDUE,
      'https://extension.illinois.edu/gardening-site/corn',
      MONTANA,
      PENN_STATE_SEEDS,
      OREGON_SCHEDULE,
      'https://extension.umaine.edu/gardening/manual/propagation/plant-from-spring-to-fall/',
    ],
  },
  okra: {
    cropId: 'okra',
    // USU offers indoor starts for short seasons, and Iowa says seedlings transplant poorly.
    defaultMethod: 'direct',
    methods: {
      indoors: {
        // min: Purdue ('at least two weeks after'). ideal: Illinois 2017 (May 10, with frost April
        // 22: 18 days), the named date nearest the midpoint. max: Illinois 2017 (June 1: 40 days).
        outdoor: { anchor: 'last-frost', weeks: { min: 2, ideal: 18 / 7, max: 40 / 7 } },
        // min: USU okra, Missouri (4). max: Minnesota's seed-starting table (9). ideal: 6, named by
        // Iowa, Montana, and Missouri.
        weeksIndoors: { min: 4, ideal: 6, max: 9 },
      },
      direct: {
        // min: Illinois okra (a week after). ideal: Maryland, USU okra, Iowa (2 weeks after).
        // max: Illinois 2017 (40 days after). Montana alone sows before last frost, so its date is
        // left out.
        outdoor: { anchor: 'last-frost', weeks: { min: 1, ideal: 2, max: 40 / 7 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/okra-in-the-garden',
      PURDUE,
      ILLINOIS_2017,
      MONTANA,
      'https://extension.umd.edu/resource/growing-okra-home-garden',
      'https://yardandgarden.extension.iastate.edu/how-to/growing-okra-home-garden',
      'https://extension.illinois.edu/gardening/okra',
      'https://extension.missouri.edu/publications/g6570',
      UMN_SEED_STARTING,
    ],
  },
  edamame: {
    cropId: 'edamame',
    // Virginia Tech says it is usually direct-seeded.
    defaultMethod: 'direct',
    methods: {
      direct: {
        // min: NDSU, Virginia Tech, Florida ('after the last frost'). ideal, max: Penn State's
        // soybean (May 26, with frost May 1: 25 days), the one numbered date found.
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 25 / 7, max: 25 / 7 } },
      },
    },
    sources: [
      PENN_STATE_SEEDS,
      'https://www.ndsu.edu/agriculture/sites/default/files/2022-03/fn1836.pdf',
      'https://www.pubs.ext.vt.edu/SPES/spes-455/spes-455.html',
      'https://edis.ifas.ufl.edu/publication/HS1498/pdf',
    ],
  },
};
