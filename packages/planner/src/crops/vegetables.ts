import type { CropTiming } from '../types';

// A method holds one outdoor window, so a crop planted in spring and fall records only the spring
// one.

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

export const VEGETABLES: Record<string, CropTiming> = {
  garlic: {
    cropId: 'garlic',
    defaultMethod: 'plant',
    methods: {
      plant: {
        // min: CSU Boulder ('6 to 8 weeks before'). max: UMN ('one or two weeks after'), UW.
        // ideal: UMN, UW ('one or two weeks after'). The midpoint, -3, is outside what they give.
        outdoor: {
          anchor: 'first-frost',
          weeks: { min: -8, ideal: 1, max: 2 },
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
    },
    // Montana State ('most cultivars of asparagus are hardy to USDA Zone 3').
    minZone: 3,
    sources: [
      ILLINOIS_2019,
      'https://extension.oregonstate.edu/news/growing-asparagus-takes-patience-rewards-gardeners-years',
      'https://www.montana.edu/extension/powderriver/documents/vegetablegarden/MT198365AG.pdf',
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
        // min: UNH, Cornell, UConn, Iowa (4). max: Montana, Mississippi, Clemson (8). ideal:
        // midpoint, since all give ranges.
        weeksIndoors: { min: 4, ideal: 6, max: 8, idealIsMidpoint: true },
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
    ],
  },
  cabbage: {
    cropId: 'cabbage',
    // Minnesota says to start spring cabbage indoors, and CSU says transplants are typical.
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: Purdue, Montana, Illinois 2019 (6 weeks before). ideal: UNH, CSU, Purdue, Illinois
        // 2019, UConn (4). max: USU cabbage, CSU (2).
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -6, ideal: -4, max: -2 },
        },
        // min: UNH, Cornell, UMN, UConn, Iowa (4). max: Montana, Mississippi (8). ideal:
        // midpoint, since all give ranges.
        weeksIndoors: { min: 4, ideal: 6, max: 8, idealIsMidpoint: true },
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
        // min, ideal: Montana, Cornell, Mississippi (4). max: Cornell, Mississippi (6).
        weeksIndoors: { min: 4, ideal: 4, max: 6 },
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
        // min: USU cauliflower (3 weeks before). max: Illinois 2017 (3 days after). ideal:
        // midpoint.
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -3, ideal: -9 / 7, max: 3 / 7, idealIsMidpoint: true },
        },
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
    ],
  },
  // USU, Minnesota, Cornell, and Illinois recommend a fall crop. This is the spring window others
  // give.
  'brussels-sprouts': {
    cropId: 'brussels-sprouts',
    defaultMethod: 'indoors',
    methods: {
      indoors: {
        // min: Purdue, Montana (6 weeks before). ideal: UNH, Purdue, UConn (4). max: UNH, CSU
        // mountain guide (2).
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -6, ideal: -4, max: -2 },
        },
        // min: UNH, UConn, Iowa, Illinois (4). max: Montana, Mississippi, Colorado vegetable guide
        // (8). ideal: midpoint, since all give ranges.
        weeksIndoors: { min: 4, ideal: 6, max: 8, idealIsMidpoint: true },
      },
    },
    sources: [
      UNH,
      CSU_MOUNTAIN,
      COLORADO_GUIDE,
      PURDUE,
      'https://extension.illinois.edu/gardening/brussels-sprouts',
      MONTANA,
      MISSISSIPPI,
      UCONN,
      IOWA,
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
        // min: Purdue (6 weeks before). ideal: Purdue, CSU, CSU mountain guide, Cornell (4).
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
        // min: Mississippi (8). max: UNH, Iowa (12). ideal: 10, named by UNH, Montana, Iowa, and
        // Mississippi.
        weeksIndoors: { min: 8, ideal: 10, max: 12 },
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
        // min: Virginia Tech (6). max: USU artichoke (3 months). ideal: midpoint.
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
};
