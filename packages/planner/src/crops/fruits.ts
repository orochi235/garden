import type { CropTiming } from '../types';

const MISSISSIPPI = 'https://extension.msstate.edu/sites/default/files/publications/P3616_web.pdf';
const MISSOURI = 'https://extension.missouri.edu/publications/g6570';

// Sweet and hot peppers: the sources time them as one crop.
const PEPPER: Omit<CropTiming, 'cropId'> = {
  defaultMethod: 'indoors',
  // ends: Maryland, Clemson, and Colorado.
  ends: 'frost',
  methods: {
    indoors: {
      // min: USU, Clemson ('after' frost). ideal: USU planting dates, UNH, Purdue, CSU, Illinois
      // 2019 (2 weeks). max: Illinois 2017 (June 1, with frost April 22: 40 days).
      outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 40 / 7 } },
      // min: CSU, Clemson, UW, VT (6). max: USU, UNH (10). ideal: 8, named by all of them and UMN.
      weeksIndoors: { min: 6, ideal: 8, max: 10 },
    },
    direct: {
      // min: Illinois 2019 (2 weeks after). ideal: Illinois 2017 (May 10, with frost April 22: 18
      // days), nearest the midpoint. max: Illinois 2017 (June 1: 40 days). Utah alone sows before
      // last frost, so its date is left out.
      outdoor: { anchor: 'last-frost', weeks: { min: 2, ideal: 18 / 7, max: 40 / 7 } },
    },
  },
  sources: [
    'https://extension.usu.edu/yardandgarden/research/peppers-in-the-garden',
    'https://extension.umn.edu/vegetables/growing-peppers',
    'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
    'https://extension.colostate.edu/resource/vegetable-planting-guide/',
    'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
    'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
    'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
    'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
    'https://hort.extension.wisc.edu/files/2014/11/A3687.pdf',
    'https://hgic.clemson.edu/factsheet/pepper/',
    'https://www.pubs.ext.vt.edu/426/426-413/426-413.html',
    'https://extension.umd.edu/resource/growing-peppers-home-garden',
    'https://extension.colostate.edu/resource/peppers-and-eggplants/',
  ],
};

// Cherry tomatoes are tomatoes: they share the timing.
const TOMATO: Omit<CropTiming, 'cropId'> = {
  defaultMethod: 'indoors',
  // ends: Clemson and Maryland.
  ends: 'frost',
  methods: {
    indoors: {
      // min: UMN, USU ('after all frost danger'). ideal: USU planting dates, Purdue, CSU, the Illinois
      // salsa garden sheet ('2 weeks').
      // max: Illinois 2017 (May 10, with frost April 22: 18 days).
      outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 18 / 7 } },
      // min: UW (4). max: Missouri (10, for plants in pots). ideal: 8, named by UW, UNH, USU, North
      // Dakota, Penn State, Oregon, Mississippi, South Dakota, and Missouri.
      weeksIndoors: { min: 4, ideal: 8, max: 10 },
      // Clemson ('a week before transplanting'). Minnesota says 'the next week or two' and Wisconsin '10
      // to 14 days', so 7 is the short end of what they give.
      hardenOffDays: 7,
    },
    direct: {
      // min: Illinois 2019 ('on the average frost-free date'). ideal: Illinois 2017 (April 25, with
      // frost April 22: 3 days), nearest the midpoint. max: Illinois 2017 (May 10: 18 days). Utah
      // alone sows before last frost, so its date is left out.
      outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 3 / 7, max: 18 / 7 } },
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
    'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
    'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
    'https://extension.purdue.edu/foodlink/food.php?food=tomato',
    'https://www.library.nd.gov/statedocs/NDSUExtensionService/h1139.pdf',
    'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-transplanting-guide/@@download/file/Vegetable-Transplanting-Guide.pdf',
    'https://extension.oregonstate.edu/catalog/pub/eastern-oregon-seed-starting-schedule',
    MISSISSIPPI,
    'https://extension.sdstate.edu/basics-seed-starting-flowers-and-vegetables',
    MISSOURI,
    'https://extension.illinois.edu/sites/default/files/salsa_garden.pdf',
    'https://extension.umd.edu/resource/growing-tomatoes-home-garden',
  ],
};

export const FRUITS: Record<string, CropTiming> = {
  tomato: { cropId: 'tomato', ...TOMATO },
  'cherry-tomato': { cropId: 'cherry-tomato', ...TOMATO },
  'pepper-sweet': { cropId: 'pepper-sweet', ...PEPPER },
  'pepper-hot': { cropId: 'pepper-hot', ...PEPPER },
  tomatillo: {
    cropId: 'tomatillo',
    defaultMethod: 'indoors',
    // ends: Utah.
    ends: 'frost',
    methods: {
      indoors: {
        // min: USU, UMN, SDSU ('after' frost). ideal, max: University of Saskatchewan (2 weeks).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 2 } },
        // min: UMN, SDSU (4). max: USU, NC State (8). ideal: 6, the midpoint: USU and NC State name
        // 6 and 8, and UMN and SDSU name 4 and 5.
        weeksIndoors: { min: 4, ideal: 6, max: 8 },
      },
      // No direct method: the one number, Utah's, is before last frost, and NC State says to sow
      // after it.
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/tomatillos-in-the-garden',
      'https://extension.umn.edu/vegetables/growing-tomatillos-and-ground-cherries',
      'https://extension.sdstate.edu/tomatillo-how-grow-it',
      'https://wilkes.ces.ncsu.edu/news/growing-tomatillos-in-the-home-garden/',
      'https://gardening.usask.ca/gardening-advice/gardenline-nested-pages/food-plant-pages/vegetables/tomatillos.php',
    ],
  },
  'ground-cherry': {
    cropId: 'ground-cherry',
    defaultMethod: 'indoors',
    // ends: MOFGA.
    ends: 'frost',
    methods: {
      indoors: {
        // min: UMN ('after' frost). ideal: both Penn State pages (2 weeks). max: Penn State (4).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 4 } },
        // min: UMN, Mississippi (6). max: Penn State (9: it sows about 6 weeks before last frost
        // and sets out up to 3 weeks after). ideal: 8, named by Mississippi and Penn State, a tie
        // with 6 and nearer the midpoint, 7.5, which is outside the UMN and Penn State ranges.
        weeksIndoors: { min: 6, ideal: 8, max: 9 },
      },
    },
    sources: [
      'https://extension.umn.edu/vegetables/growing-tomatillos-and-ground-cherries',
      'https://extension.psu.edu/growing-ground-cherries',
      'https://extension.psu.edu/programs/master-gardener/counties/susquehanna/news/off-the-beaten-path-ground-cherries',
      MISSISSIPPI,
      'https://www.mofga.org/?p=22454',
    ],
  },
  eggplant: {
    cropId: 'eggplant',
    defaultMethod: 'indoors',
    // ends: Georgia.
    ends: 'frost',
    methods: {
      indoors: {
        // min: USU, Clemson ('after' frost). ideal: USU planting dates, UNH, Purdue, CSU (2 weeks).
        // max: Illinois 2017 (June 1, with frost April 22: 40 days).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 40 / 7 } },
        // min: CSU, Clemson (6). max: USU, UNH, VT (10). ideal: 8, named by USU, UNH, VT, Clemson,
        // and UMN.
        weeksIndoors: { min: 6, ideal: 8, max: 10 },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/eggplant-in-the-garden',
      'https://extension.umn.edu/vegetables/growing-eggplant',
      'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
      'https://hgic.clemson.edu/factsheet/eggplant/',
      'https://www.pubs.ext.vt.edu/426/426-413/426-413.html',
      'https://fieldreport.caes.uga.edu/?p=61699',
    ],
  },
  cucumber: {
    cropId: 'cucumber',
    defaultMethod: 'direct',
    // ends: Cornell, Virginia Tech, and Clemson.
    ends: 'picked',
    frostTender: true,
    methods: {
      indoors: {
        // min: USU, Clemson ('after' frost). ideal: UNH, Purdue, Illinois 2019 (2 weeks).
        // max: Illinois 2017 (June 1, with frost April 22: 40 days).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 40 / 7 } },
        // min: Clemson, CSU (2). max: USU (6). ideal: 3, named by the most (Clemson, UNH, CSU, Virginia
        // Tech); the midpoint, 4, is outside both Clemson and CSU.
        weeksIndoors: { min: 2, ideal: 3, max: 6 },
        // first, min: NC State. max: NC State. ideal: midpoint.
        // lasts, min: Missouri. max: Dalhousie. ideal: midpoint.
        picking: {
          first: { min: 28, ideal: 32.5, max: 37, idealIsMidpoint: true },
          lasts: { min: 14, ideal: 22, max: 30, idealIsMidpoint: true },
        },
      },
      direct: {
        // min: USU planting dates, CSU (on the frost date). ideal: Purdue, Illinois 2019 (2 weeks).
        // max: Illinois 2017.
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 40 / 7 } },
        // first, min: Florida. ideal: Maryland, Virginia Tech, Colorado, and 8 more. max: Virginia
        // Tech, Clemson, Georgia, and 4 more.
        // lasts, min: Missouri. max: Dalhousie. ideal: midpoint.
        picking: {
          first: { min: 40, ideal: 50, max: 70 },
          lasts: { min: 14, ideal: 22, max: 30, idealIsMidpoint: true },
        },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/cucumber-in-the-garden',
      // The default method: UMN ('the best way to start cucumbers is direct seeding').
      'https://extension.umn.edu/vegetables/growing-cucumbers',
      'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.colostate.edu/resource/cucumbers-pumpkins-squash-and-melons/',
      'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
      'https://hgic.clemson.edu/factsheet/cucumber/',
      'https://www.pubs.ext.vt.edu/426/426-406/426-406.html',
      'https://blogs.cornell.edu/fruition/2021/06/23/a-succession-planting-calendar-for-st-lawrence-county',
      'https://content.ces.ncsu.edu/central-north-carolina-planting-calendar-for-annual-vegetables-fruits-and-herbs',
      'https://extension.missouri.edu/news/get-into-a-two-week-planting-schedule',
      'https://www.dal.ca/faculty/agriculture/news-events/news/2020/07/28/succession_planting.html',
      'https://floridafresh.ifas.ufl.edu/PlantDetails/Details/16',
      'https://extension.umd.edu/resource/growing-cucumbers-home-garden',
      'https://fieldreport.caes.uga.edu/publications/C1034',
    ],
  },
  melon: {
    cropId: 'melon',
    defaultMethod: 'indoors',
    // ends: SARE, Clemson, and Iowa.
    ends: 'picked',
    frostTender: true,
    methods: {
      indoors: {
        // min: USU ('after' frost). ideal: UNH, Purdue, CSU, Illinois 2019 (2 weeks).
        // max: Illinois 2017 (June 1, with frost April 22: 40 days).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 40 / 7 } },
        // min: CSU (2). max: USU (6). ideal: 3, named by UNH, CSU, and VT.
        weeksIndoors: { min: 2, ideal: 3, max: 6 },
        // first, min: NC State. ideal: Maryland and Montana. max: Maryland and Montana.
        // lasts, min and ideal: Utah and SARE. max: Utah.
        picking: {
          first: { min: 57, ideal: 80, max: 100 },
          lasts: { min: 14, ideal: 14, max: 21 },
        },
      },
      direct: {
        // min: USU ('after' frost). ideal: USU planting dates, CSU, Illinois 2019 (2 weeks).
        // max: Illinois 2017.
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 40 / 7 } },
        // first, min: South Dakota. ideal: Colorado, NC State, Tennessee, South Dakota, and
        // Florida. max: Virginia Tech.
        // lasts, min and ideal: Utah and SARE. max: Utah.
        picking: {
          first: { min: 60, ideal: 85, max: 130 },
          lasts: { min: 14, ideal: 14, max: 21 },
        },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/cantaloupe-in-the-garden',
      'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.colostate.edu/resource/cucumbers-pumpkins-squash-and-melons/',
      'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
      'https://www.pubs.ext.vt.edu/426/426-406/426-406.html',
      'https://www.sare.org/publications/northeast-crop-production-harvest-manual/melons/',
      'https://hgic.clemson.edu/factsheet/cantaloupe-honeydew-melons/',
      'https://yardandgarden.extension.iastate.edu/how-to/late-season-harvest-vegetable-garden',
      'https://content.ces.ncsu.edu/central-north-carolina-planting-calendar-for-annual-vegetables-fruits-and-herbs',
      'https://extension.umd.edu/resource/growing-melons-home-garden',
      'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container',
      'https://extension.usu.edu/vegetableguide/cucurbits/harvest-handling.php',
      'https://extension.sdstate.edu/melons-how-grow-it',
      'https://uthort.tennessee.edu/wp-content/uploads/sites/228/2023/11/D62.pdf',
      'https://floridafresh.ifas.ufl.edu/PlantDetails/Details/9',
    ],
  },
  watermelon: {
    cropId: 'watermelon',
    defaultMethod: 'indoors',
    // ends: Iowa, Montana, and Florida.
    ends: 'picked',
    frostTender: true,
    methods: {
      indoors: {
        // min: USU, Clemson ('after' frost). ideal: USU planting dates, CSU, Illinois 2019 (2 weeks).
        // max: Illinois 2017 (June 1, with frost April 22: 40 days).
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 40 / 7 } },
        // min: CSU (2). max: USU (6). ideal: 3, named by CSU and VT.
        weeksIndoors: { min: 2, ideal: 3, max: 6 },
        // first, min: Florida and Utah. ideal: Clemson, Florida, and Utah. max: Maryland and
        // Montana.
        // lasts: weak. It is from first to last picking in two of one university's variety trials,
        // and no page gives a harvest period for a garden.
        picking: {
          first: { min: 60, ideal: 90, max: 100 },
          lasts: { min: 27, ideal: 32.5, max: 38, idealIsMidpoint: true },
        },
      },
      direct: {
        // min: USU ('after' frost). ideal: CSU, Illinois 2019 (2 weeks). max: Illinois 2017.
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 40 / 7 } },
        // first, min: Arkansas. ideal: Virginia Tech, Colorado, Alabama, and 3 more. max: Arkansas.
        // lasts: weak, as above.
        picking: {
          first: { min: 70, ideal: 80, max: 130 },
          lasts: { min: 27, ideal: 32.5, max: 38, idealIsMidpoint: true },
        },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/watermelon-in-the-garden',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.colostate.edu/resource/cucumbers-pumpkins-squash-and-melons/',
      'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
      'https://hgic.clemson.edu/factsheet/watermelons/',
      'https://www.pubs.ext.vt.edu/426/426-406/426-406.html',
      'https://yardandgarden.extension.iastate.edu/how-to/late-season-harvest-vegetable-garden',
      'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container',
      'https://edis.ifas.ufl.edu/publication/PI031/pdf',
      'https://floridafresh.ifas.ufl.edu/PlantDetails/Details/40',
      'https://extension.usu.edu/answers/articles/how-long-does-it-take-to-grow-a-watermelon',
      'https://extension.umd.edu/resource/growing-melons-home-garden',
      'https://www.udel.edu/content/dam/udelImages/canr/pdfs/extension/sustainable-agriculture/vegetable-trials/2017WatermelonTrialReport.pdf',
      'https://www.udel.edu/content/dam/udelImages/canr/pdfs/extension/sustainable-agriculture/vegetable-trials/MiniWatermelonTrial2018.pdf',
      'https://www.uaex.uada.edu/publications/pdf/FSA-6012.pdf',
      'https://www.aces.edu/blog/topics/lawn-garden/planting-guide-for-home-gardening-in-alabama/',
    ],
  },
  strawberry: {
    cropId: 'strawberry',
    defaultMethod: 'plant',
    // ends: NC State and Illinois.
    ends: 'stays',
    methods: {
      plant: {
        // min, max: NC State (3 to 4 weeks before). ideal: midpoint.
        outdoor: {
          anchor: 'last-frost',
          weeks: { min: -4, ideal: -3.5, max: -3, idealIsMidpoint: true },
        },
        material: 'bare-root plants',
      },
    },
    // Illinois (zones 3 to 9).
    minZone: 3,
    sources: [
      'https://macon.ces.ncsu.edu/news/starting-your-strawberry-patch/',
      'https://web.extension.illinois.edu/hortanswers/plantdetail.cfm?PlantID=282&PlantTypeID=10',
    ],
  },
};
