import type { CropTiming } from '../types';

// Spring planting only: a method holds one outdoor window, so fall crops are not recorded.

const USU_DATES =
  'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah';
const UNH =
  'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet';
const CSU = 'https://extension.colostate.edu/resource/vegetable-planting-guide/';
const CSU_MOUNTAIN =
  'https://extension.colostate.edu/resource/vegetable-gardening-in-the-mountains/';
const PURDUE =
  'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html';
const ILLINOIS_2019 =
  'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow';
const MONTANA =
  'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container';
const MISSISSIPPI = 'https://extension.msstate.edu/sites/default/files/publications/P3616_web.pdf';
const UMD = 'https://extension.umd.edu/resource/growing-leafy-greens-home-garden';
const CLEMSON_GREENS =
  'https://hgic.clemson.edu/factsheet/arugula-kale-mesclun-mustard-and-swiss-chard/';
const UCONN = 'https://homegarden.cahnr.uconn.edu/factsheets/brassicas-brassicaceae-family/';
const OKLAHOMA = 'https://pods.okstate.edu/fact-sheets/HLA-6037pod.pdf';
const MISSOURI = 'https://extension.missouri.edu/publications/g6570';
const PENN_STATE_TRANSPLANTS =
  'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-transplanting-guide/@@download/file/Vegetable-Transplanting-Guide.pdf';

export const GREENS: Record<string, CropTiming> = {
  lettuce: {
    cropId: 'lettuce',
    defaultMethod: 'direct',
    // ends: Illinois, Purdue, and Utah.
    ends: 'picked',
    methods: {
      indoors: {
        // min, ideal: UNH, Purdue, CSU, Montana (4 weeks before). max: USU lettuce ('near the
        // last frost-free date').
        outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: -4, max: 0 } },
        // min: UNH, UMN, Montana, Mississippi (4). max: Missouri (8, for head lettuce). ideal: 4.
        weeksIndoors: { min: 4, ideal: 4, max: 8 },
        // first, min: NC State. ideal: NC State and Montana. max: NC State and Penn State.
        // lasts, min: Tennessee and Colorado. ideal: Tennessee and Colorado. max: Penn State.
        picking: { first: { min: 15, ideal: 25, max: 60 }, lasts: { min: 14, ideal: 21, max: 58 } },
      },
      direct: {
        // min: UW, Illinois 2019 (6 weeks before). ideal: CSU, CSU mountain guide, Purdue, Montana,
        // UW, Illinois 2019 (4). max: USU lettuce, USU planting dates, CSU, Purdue (2).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: -2 } },
        // first, min: Tennessee and Clemson. ideal: Tennessee, Montana, Georgia, and 7 more. max:
        // Wisconsin.
        // lasts, min: Tennessee and Colorado. ideal: Tennessee and Colorado. max: Tennessee.
        picking: {
          first: { min: 30, ideal: 60, max: 120 },
          lasts: { min: 14, ideal: 21, max: 42 },
        },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/lettuce-in-the-garden',
      USU_DATES,
      UNH,
      'https://extension.umn.edu/vegetables/growing-lettuce-endive-and-radicchio',
      CSU,
      CSU_MOUNTAIN,
      PURDUE,
      ILLINOIS_2019,
      'https://hort.extension.wisc.edu/files/2023/12/A3905-05.pdf',
      MONTANA,
      MISSISSIPPI,
      MISSOURI,
      'https://extension.illinois.edu/gardening/lettuce',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-29-w.html',
      'https://content.ces.ncsu.edu/central-north-carolina-planting-calendar-for-annual-vegetables-fruits-and-herbs',
      'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-transplanting-guide/@@download/file/Vegetable-Transplanting-Guide.pdf',
      'https://knox.tennessee.edu/wp-content/uploads/sites/202/2020/11/Cool-Season-Vegetable-Gardening.pdf',
      'https://growgive.extension.colostate.edu/wp-content/uploads/sites/63/2021/01/Colorado-Vegetable-Guide-2.1.pdf',
      'https://uthort.tennessee.edu/wp-content/uploads/sites/228/2023/11/D68.pdf',
      'https://hgic.clemson.edu/factsheet/planning-a-garden/',
      'https://secure.caes.uga.edu/extension/publications/files/html/c963/C963VegeChart.pdf',
      'https://hort.extension.wisc.edu/files/2014/11/A3788.pdf',
    ],
  },
  kale: {
    cropId: 'kale',
    // Clemson prefers transplants for a spring crop.
    defaultMethod: 'indoors',
    // ends: Utah and Virginia Tech.
    ends: 'stays',
    methods: {
      indoors: {
        // min: Purdue (6 weeks before). ideal: USU kale, UNH, Purdue, UConn (4). max: Montana (2
        // weeks after, its latest sowing date).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 2 } },
        // min: UMD (3). max: Clemson (8). ideal: 6, named by USU, UNH, Mississippi, Clemson,
        // and UConn. UMN names 4.
        weeksIndoors: { min: 3, ideal: 6, max: 8 },
      },
      direct: {
        // min: Purdue (6 weeks before). ideal: USU kale, Purdue, CSU mountain guide, UMD (4).
        // max: Montana (2 weeks after).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 2 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/kale-in-the-garden',
      UNH,
      'https://extension.umn.edu/vegetables/growing-collards-and-kale',
      CSU_MOUNTAIN,
      PURDUE,
      MONTANA,
      MISSISSIPPI,
      UMD,
      CLEMSON_GREENS,
      UCONN,
      'https://pubs.ext.vt.edu/426/426-408/426-408.html',
    ],
  },
  chard: {
    cropId: 'chard',
    defaultMethod: 'direct',
    // ends: Virginia Tech, Utah, and Colorado.
    ends: 'stays',
    methods: {
      indoors: {
        // min: Purdue (4 weeks before). ideal: USU chard, UNH, Purdue, CSU (2).
        // max: USU chard, CSU (on the frost date).
        outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: -2, max: 0 } },
        // min: UNH, UMN, Mississippi, Penn State (4). max: Clemson (8). ideal: 6, the midpoint.
        // Those four name 4, and USU, UNH, Mississippi, and Clemson name 6.
        weeksIndoors: { min: 4, ideal: 6, max: 8 },
      },
      direct: {
        // min: Illinois 2019 (6 weeks before). ideal: USU chard, UNH, Purdue, CSU mountain guide,
        // Montana, Illinois 2019 (4). max: CSU (on the frost date). Also Cornell (2 to 3 weeks
        // before).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 0 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/swiss-chard-in-the-garden',
      USU_DATES,
      UNH,
      'https://extension.umn.edu/vegetables/growing-spinach-and-swiss-chard',
      CSU,
      CSU_MOUNTAIN,
      PURDUE,
      ILLINOIS_2019,
      MONTANA,
      MISSISSIPPI,
      CLEMSON_GREENS,
      'https://www.gardening.cornell.edu/homegardening/scene6e2d.html',
      PENN_STATE_TRANSPLANTS,
      'https://pubs.ext.vt.edu/426/426-408/426-408.html',
      'https://growgive.extension.colostate.edu/wp-content/uploads/sites/63/2021/01/Colorado-Vegetable-Guide-2.1.pdf',
    ],
  },
  'bok-choy': {
    cropId: 'bok-choy',
    defaultMethod: 'indoors',
    // ends: Florida and NC State.
    ends: 'picked',
    methods: {
      indoors: {
        // min: UConn (4 weeks before). ideal, max: Cornell, UNH ('after last frost'). Cornell's
        // page warns that cold makes spring plants bolt.
        outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: 0, max: 0 } },
        // min: UMD (3). max: Cornell, Mississippi, UConn (6). ideal: midpoint, since all four
        // give ranges.
        weeksIndoors: { min: 3, ideal: 4.5, max: 6, idealIsMidpoint: true },
        // first: the days from sowing less the 10 to 14 that Oklahoma State takes off for plants
        // started in trays. NC State gives 30 to 75, whose middle is later than from seed.
        // lasts, min: Toronto Metropolitan. max: Toronto Metropolitan. ideal: midpoint.
        picking: {
          first: { min: 21, ideal: 28, max: 50 },
          lasts: { min: 14, ideal: 17.5, max: 21, idealIsMidpoint: true },
        },
      },
      direct: {
        // min: UMD (4 weeks before). ideal, max: Cornell ('after last frost').
        outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: 0, max: 0 } },
        // first, min: California. ideal: Florida, Penn State, and Kansas State. max: Penn State.
        // lasts, min: Toronto Metropolitan. max: Toronto Metropolitan. ideal: midpoint.
        picking: {
          first: { min: 35, ideal: 40, max: 60 },
          lasts: { min: 14, ideal: 17.5, max: 21, idealIsMidpoint: true },
        },
      },
    },
    sources: [
      MISSISSIPPI,
      UMD,
      UCONN,
      'https://extension.unh.edu/blog/2019/04/cool-season-vegetables',
      'https://www.gardening.cornell.edu/homegardening/scene0bdf.html',
      'https://ask.ifas.ufl.edu/publication/HS1337',
      'https://plants.ces.ncsu.edu/plants/brassica-rapa-chinensis-group/common-name/bok-choy/',
      'https://torontomu.ca/university-business-services/urban-farm/resources/crop-reference-chart-crop-planning',
      'https://content.ces.ncsu.edu/central-north-carolina-planting-calendar-for-annual-vegetables-fruits-and-herbs',
      'https://ccfruitandnuts.ucanr.edu/sites/default/files/2020-02/296046.pdf',
      'https://extension.psu.edu/programs/master-gardener/counties/allegheny/news/fall-vegetables-with-succession-planting',
      'https://bookstore.ksre.ksu.edu/download/vegetable-garden-planting-guide-revised_MF315',
    ],
  },
  arugula: {
    cropId: 'arugula',
    defaultMethod: 'direct',
    // ends: Illinois, Wisconsin, and Georgia.
    ends: 'picked',
    methods: {
      direct: {
        // min: Oklahoma (8 weeks before). ideal, max: UC Master Gardeners (1 week before). The two
        // tie, equally far from the midpoint, so the later date.
        outdoor: { anchor: 'last-frost', weeks: { min: -8, ideal: -1, max: -1 } },
        // first, min: Tennessee. ideal: NC State, Tennessee, and West Virginia. max: Clemson and
        // Florida.
        // lasts: no source, so it is lifted all at once.
        picking: { first: { min: 25, ideal: 50, max: 60 }, lasts: { min: 0, ideal: 0, max: 0 } },
      },
    },
    sources: [
      'https://ucanr.edu/blog/uc-master-gardeners-diggin-it-slo/article/arugala',
      OKLAHOMA,
      'https://extension.illinois.edu/blogs/good-growing/2018-11-07-arugula-new-trendy-green-old-world',
      'https://hort.extension.wisc.edu/articles/arugula',
      'https://uthort.tennessee.edu/wp-content/uploads/sites/228/2023/11/D68.pdf',
      'https://content.ces.ncsu.edu/central-north-carolina-planting-calendar-for-annual-vegetables-fruits-and-herbs',
      'https://extension.wvu.edu/lawn-gardening-pests/gardening/wv-garden-guide/growing-greens-in-west-virginia',
      'https://hgic.clemson.edu/factsheet/arugula-kale-mesclun-mustard-and-swiss-chard/',
      'https://ask.ifas.ufl.edu/publication/VH021',
    ],
  },
  spinach: {
    cropId: 'spinach',
    defaultMethod: 'direct',
    // ends: Illinois, Maryland, and Clemson.
    ends: 'picked',
    methods: {
      indoors: {
        // min: UNH, Purdue (6 weeks before). ideal: Purdue, CSU (4), a tie with 6 and nearer the
        // midpoint. max: USU spinach (on the frost date).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 0 } },
        // min: UNH, Mississippi (4). max: USU, UNH, Mississippi (6). ideal: midpoint.
        weeksIndoors: { min: 4, ideal: 5, max: 6, idealIsMidpoint: true },
        // first: the days from sowing less the 10 to 14 that Oklahoma State takes off for plants
        // started in trays. No page gives days from transplanting.
        // lasts, min: Colorado. ideal: Tennessee and Colorado. max: Penn State.
        picking: { first: { min: 11, ideal: 28, max: 80 }, lasts: { min: 7, ideal: 21, max: 28 } },
      },
      direct: {
        // min: Colorado vegetable guide (8 weeks before). ideal: USU spinach,
        // CSU, CSU mountain guide, Purdue, Illinois 2019 (4). max: USU spinach, CSU (2). Also
        // Montana (6 weeks before).
        outdoor: { anchor: 'last-frost', weeks: { min: -8, ideal: -4, max: -2 } },
        // first, min: Kansas State and West Virginia. ideal: Tennessee, Penn State, Montana, and 7
        // more. max: Oklahoma State.
        // lasts, min: Colorado. ideal: Tennessee and Colorado. max: Penn State.
        picking: { first: { min: 25, ideal: 40, max: 90 }, lasts: { min: 7, ideal: 21, max: 28 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/spinach-in-the-garden',
      UNH,
      CSU,
      CSU_MOUNTAIN,
      PURDUE,
      ILLINOIS_2019,
      MONTANA,
      MISSISSIPPI,
      'https://growgive.extension.colostate.edu/wp-content/uploads/sites/63/2021/01/Colorado-Vegetable-Guide-2.1.pdf',
      'https://extension.illinois.edu/gardening/spinach',
      'https://extension.umd.edu/resource/growing-spinach-home-garden',
      'https://hgic.clemson.edu/factsheet/spinach/',
      'https://knox.tennessee.edu/wp-content/uploads/sites/202/2020/11/Cool-Season-Vegetable-Gardening.pdf',
      'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-seed-planting-guide/@@download/file/Vegetable-Seed-Planting-Guide.pdf',
      'https://pods.okstate.edu/fact-sheets/HLA-6031pod2015.pdf',
      'https://bookstore.ksre.ksu.edu/download/vegetable-garden-planting-guide-revised_MF315',
      'https://extension.wvu.edu/lawn-gardening-pests/gardening/wv-garden-guide/growing-greens-in-west-virginia',
      'https://extension.psu.edu/programs/master-gardener/counties/allegheny/news/fall-vegetables-with-succession-planting',
    ],
  },
  'collard-greens': {
    cropId: 'collard-greens',
    // Clemson prefers transplants for a spring crop.
    defaultMethod: 'indoors',
    // ends: Virginia Tech and Clemson.
    ends: 'stays',
    methods: {
      indoors: {
        // min: Purdue (6 weeks before). ideal: Purdue, UConn (4). max: Montana (2 weeks after,
        // its latest sowing date).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 2 } },
        // min: UMD (3). max: Clemson (8). ideal: 6, named by Mississippi, Clemson, UConn, and
        // Missouri. UMN names 4.
        weeksIndoors: { min: 3, ideal: 6, max: 8 },
      },
      direct: {
        // min: Purdue (6 weeks before). ideal: Purdue, Montana, UMD (4). max: Montana (2 weeks
        // after).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 2 } },
      },
    },
    sources: [
      PURDUE,
      MONTANA,
      MISSISSIPPI,
      UMD,
      UCONN,
      'https://extension.umn.edu/vegetables/growing-collards-and-kale',
      'https://hgic.clemson.edu/factsheet/collard/',
      MISSOURI,
      'https://pubs.ext.vt.edu/426/426-408/426-408.html',
    ],
  },
  endive: {
    cropId: 'endive',
    defaultMethod: 'direct',
    // ends: Mississippi, Cornell, and Arkansas.
    ends: 'picked',
    methods: {
      indoors: {
        // min: Penn State (April 1, with frost May 1: 30 days before). ideal: Cornell (2 weeks
        // before), tied with Penn State's date and later. max: Cornell, USU planting dates (its
        // sowing date).
        outdoor: { anchor: 'last-frost', weeks: { min: -30 / 7, ideal: -2, max: -2 } },
        // min: UMN (4, for lettuce; it says to grow chicories in similar ways). max, ideal: 8, named
        // by Cornell and Penn State.
        weeksIndoors: { min: 4, ideal: 8, max: 8 },
        // first: Penn State.
        // lasts: Penn State.
        picking: { first: { min: 60, ideal: 60, max: 60 }, lasts: { min: 28, ideal: 28, max: 28 } },
      },
      direct: {
        // min: CSU mountain guide, Cornell (4 weeks before). ideal: USU planting dates, Cornell
        // (2), a tie with 4, so the later date. max: the same.
        outdoor: { anchor: 'last-frost', weeks: { min: -4, ideal: -2, max: -2 } },
        // first, min: Penn State and Maryland. ideal: Penn State, Purdue, Wisconsin, Kentucky, and
        // Arkansas. max: Arkansas.
        // lasts: Penn State.
        picking: { first: { min: 40, ideal: 90, max: 98 }, lasts: { min: 28, ideal: 28, max: 28 } },
      },
    },
    sources: [
      USU_DATES,
      CSU_MOUNTAIN,
      'https://www.gardening.cornell.edu/homegardening/scene79ad.html',
      'https://extension.umn.edu/vegetables/growing-lettuce-endive-and-radicchio',
      PENN_STATE_TRANSPLANTS,
      'https://extension.msstate.edu/sites/default/files/publications/P3616_web.pdf',
      'https://www.uaex.uada.edu/publications/PDF/FSA-6068.pdf',
      'https://extension.psu.edu/programs/master-gardener/counties/allegheny/news/fall-vegetables-with-succession-planting',
      'https://extension.umd.edu/sites/extension.umd.edu/files/2022-04/2%20VEGETABLES%20FOR%20SPRING%20AND%20FALL%20PLANTING%20and%20Summer.pdf',
      'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-seed-planting-guide/@@download/file/Vegetable-Seed-Planting-Guide.pdf',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-29-w.html',
      'https://hort.extension.wisc.edu/files/2014/11/A3788.pdf',
      'https://plantpathology.ca.uky.edu/files/id128.pdf',
    ],
  },
  'mustard-greens': {
    cropId: 'mustard-greens',
    // Mississippi, Illinois, and CSU time only sowing. Purdue's spring table says mustard can be
    // sown or transplanted, and its fall table that it is typically sown. Clemson's transplant
    // preference is for greens as a group.
    defaultMethod: 'direct',
    // ends: Illinois, Arkansas, and Virginia Tech.
    ends: 'picked',
    methods: {
      indoors: {
        // min, max: Purdue (6 to 2 weeks before). ideal: midpoint.
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -6, ideal: -4, max: -2, idealIsMidpoint: true },
        },
        // min: UMD (3). max: Clemson (8). ideal: 5 (UMD); the midpoint, 5.5, is in neither range,
        // and 5 ties with 6, so the fewer weeks.
        weeksIndoors: { min: 3, ideal: 5, max: 8 },
        // first: the days from sowing less the 10 to 14 that Oklahoma State takes off for plants
        // started in trays. No page gives days from transplanting.
        // lasts, min: Tennessee. max: Tennessee. ideal: midpoint.
        picking: {
          first: { min: 11, ideal: 28, max: 65 },
          lasts: { min: 21, ideal: 31.5, max: 42, idealIsMidpoint: true },
        },
      },
      direct: {
        // min: Purdue, Mississippi mustard (6 weeks before). ideal: Purdue, Mississippi, CSU
        // mountain guide, UMD (4). max: Illinois mustard (a second sowing on the frost date).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 0 } },
        // first, min: Clemson and West Virginia. ideal: NC State, Clemson, Kansas State, and 6
        // more. max: Arkansas.
        // lasts, min: Tennessee. max: Tennessee. ideal: midpoint.
        picking: {
          first: { min: 25, ideal: 40, max: 75 },
          lasts: { min: 21, ideal: 31.5, max: 42, idealIsMidpoint: true },
        },
      },
    },
    sources: [
      PURDUE,
      CSU_MOUNTAIN,
      'https://extension.msstate.edu/lawn-and-garden/vegetable-gardens/mustard-greens',
      'https://extension.illinois.edu/gardening/mustard',
      UMD,
      CLEMSON_GREENS,
      'https://www.uaex.uada.edu/publications/PDF/FSA-6072.pdf',
      'https://pubs.ext.vt.edu/426/426-408/426-408.html',
      'https://knox.tennessee.edu/wp-content/uploads/sites/202/2020/11/Cool-Season-Vegetable-Gardening.pdf',
      'https://pods.okstate.edu/fact-sheets/HLA-6031pod2015.pdf',
      'https://extension.wvu.edu/lawn-gardening-pests/gardening/wv-garden-guide/growing-greens-in-west-virginia',
      'https://content.ces.ncsu.edu/central-north-carolina-planting-calendar-for-annual-vegetables-fruits-and-herbs',
      'https://hgic.clemson.edu/factsheet/planning-a-garden/',
      'https://bookstore.ksre.ksu.edu/download/vegetable-garden-planting-guide-revised_MF315',
    ],
  },
};
