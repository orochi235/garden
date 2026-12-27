import type { CropTiming } from '../types';

export const ROOT_VEGETABLES: Record<string, CropTiming> = {
  carrot: {
    cropId: 'carrot',
    defaultMethod: 'direct',
    // ends: Penn State and Maryland.
    ends: 'picked',
    methods: {
      direct: {
        // min: UW ('4-6 weeks before'). ideal: USU planting dates, USU carrot, Illinois, CSU #720
        // (all name 2 weeks before). max: Illinois 2017 (April 25, with frost April 22: 3 days).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -2, max: 3 / 7 } },
        // first, min: Utah. ideal: Kansas State, Virginia Tech, Iowa, and 4 more. max: Florida.
        // lasts, min: Colorado. max: Colorado. ideal: midpoint.
        picking: {
          first: { min: 50, ideal: 80, max: 120 },
          lasts: { min: 42, ideal: 49, max: 56, idealIsMidpoint: true },
        },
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
      'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-seed-planting-guide/@@download/file/Vegetable-Seed-Planting-Guide.pdf',
      'https://extension.umd.edu/resource/growing-carrots-home-garden',
      'https://extension.usu.edu/washington/files/planting-dates-fall.pdf',
      'https://bookstore.ksre.ksu.edu/download/vegetable-garden-planting-guide-revised_MF315',
      'https://www.pubs.ext.vt.edu/content/dam/pubs_ext_vt_edu/426/426-422/SPES-789.pdf',
      'https://yardandgarden.extension.iastate.edu/how-to/vegetable-harvest-guide',
      'https://ask.ifas.ufl.edu/publication/VH021',
      'https://growgive.extension.colostate.edu/wp-content/uploads/sites/63/2021/01/Colorado-Vegetable-Guide-2.1.pdf',
    ],
  },
  potato: {
    cropId: 'potato',
    defaultMethod: 'plant',
    // ends: Montana and Maryland.
    ends: 'picked',
    frostTender: true,
    methods: {
      plant: {
        // min: Illinois ('four to six weeks ahead'). max: CSU #720 ('0-2 weeks before').
        // ideal: USU, USU planting dates, CSU mountain guide, UNH, CSU #720 (all name 2 weeks
        // before).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -2, max: 0 } },
        material: 'seed potatoes',
        // first, min: Kansas State and Alabama. ideal: Kansas State, Mississippi, Iowa, and 4 more.
        // max: Montana.
        // lasts: Penn State gives one date for the first and last harvest. New potatoes, which come
        // sooner, are left out.
        picking: { first: { min: 70, ideal: 90, max: 140 }, lasts: { min: 0, ideal: 0, max: 0 } },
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
      'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container',
      'https://extension.umd.edu/resource/growing-potatoes-home-garden',
      'https://bookstore.ksre.ksu.edu/download/vegetable-garden-planting-guide-revised_MF315',
      'https://www.aces.edu/blog/topics/lawn-garden/planting-guide-for-home-gardening-in-alabama/',
      'https://extension.msstate.edu/sites/default/files/publications/P3616_web.pdf',
      'https://yardandgarden.extension.iastate.edu/how-to/vegetable-harvest-guide',
      'https://growgive.extension.colostate.edu/wp-content/uploads/sites/63/2021/01/Colorado-Vegetable-Guide-2.1.pdf',
      'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-transplanting-guide/@@download/file/Vegetable-Transplanting-Guide.pdf',
    ],
  },
  radish: {
    cropId: 'radish',
    defaultMethod: 'direct',
    // ends: Illinois and Maryland.
    ends: 'picked',
    methods: {
      direct: {
        // min: Washington State (8 weeks before). ideal: Cornell, Purdue, Illinois 2019, Montana,
        // Washington State, Oregon (all name 6 weeks before). max: Illinois 2017 (April 25, with
        // frost April 22: 3 days). The daikon cultivar shares this spring window, though most
        // sources sow it for fall: none found dates that from a frost for a home garden. Also USU (2 to
        // 3 weeks before).
        outdoor: { anchor: 'last-frost', weeks: { min: -8, ideal: -6, max: 3 / 7 } },
        // Above 56 days is winter radishes alone, daikon among them.
        // first, min: Maryland. ideal: Utah, Kansas State, Missouri, and 6 more. max: Maryland.
        // lasts, min: Colorado. ideal: Colorado. max: Penn State.
        picking: { first: { min: 18, ideal: 25, max: 80 }, lasts: { min: 7, ideal: 14, max: 21 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/radishes-in-the-garden',
      'https://www.gardening.cornell.edu/homegardening/scene341b.html',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
      'https://s3.wp.wsu.edu/uploads/sites/2079/2014/02/EarlySpringVegGarden.pdf',
      'https://extension.oregonstate.edu/catalog/pub/eastern-oregon-seed-starting-schedule',
      'https://extension.illinois.edu/news-releases/root-vegetables',
      'https://extension.umd.edu/resource/growing-radishes-home-garden',
      'https://extension.umd.edu/sites/extension.umd.edu/files/2021-03/Radishes.pdf',
      'https://bookstore.ksre.ksu.edu/download/vegetable-garden-planting-guide-revised_MF315',
      'https://extension.missouri.edu/publications/g6201/2',
      'https://growgive.extension.colostate.edu/wp-content/uploads/sites/63/2021/01/Colorado-Vegetable-Guide-2.1.pdf',
      'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-seed-planting-guide/@@download/file/Vegetable-Seed-Planting-Guide.pdf',
    ],
  },
  beet: {
    cropId: 'beet',
    defaultMethod: 'direct',
    // ends: Maryland.
    ends: 'picked',
    methods: {
      direct: {
        // min: Illinois 2019. ideal: USU, USU planting dates, CSU #720, Purdue, Illinois 2019, Maine
        // (all name 2 weeks before). max: Illinois 2017.
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -2, max: 3 / 7 } },
        // first, min: Virginia Tech. ideal: Utah, Kansas State, Mississippi, and 6 more. max:
        // Colorado.
        // lasts, min: Colorado. max: Colorado. ideal: midpoint.
        picking: {
          first: { min: 45, ideal: 50, max: 105 },
          lasts: { min: 28, ideal: 35, max: 42, idealIsMidpoint: true },
        },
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
      'https://extension.umd.edu/resource/growing-beets-home-garden',
      'https://www.pubs.ext.vt.edu/content/dam/pubs_ext_vt_edu/426/426-422/SPES-789.pdf',
      'https://extension.usu.edu/washington/files/planting-dates-fall.pdf',
      'https://bookstore.ksre.ksu.edu/download/vegetable-garden-planting-guide-revised_MF315',
      'https://extension.msstate.edu/sites/default/files/publications/P3616_web.pdf',
      'https://growgive.extension.colostate.edu/wp-content/uploads/sites/63/2021/01/Colorado-Vegetable-Guide-2.1.pdf',
    ],
  },
  turnip: {
    cropId: 'turnip',
    defaultMethod: 'direct',
    // ends: Illinois.
    ends: 'picked',
    methods: {
      direct: {
        // min: Purdue, Montana. ideal: UNH, CSU #720, CSU mountain guide, Purdue, Illinois 2017, Penn
        // State (all name 4 weeks before). max: Illinois 2017 (April 10, with frost April 22: 12 days
        // before). Also USU (2 to 3 weeks before).
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: -12 / 7 } },
        // first, min: Virginia Tech. ideal: Utah, Mississippi, Missouri, and 7 more. max: Utah.
        // lasts: Penn State.
        picking: { first: { min: 30, ideal: 60, max: 80 }, lasts: { min: 21, ideal: 21, max: 21 } },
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
      'https://extension.illinois.edu/news-releases/root-vegetables',
      'https://www.pubs.ext.vt.edu/content/dam/pubs_ext_vt_edu/426/426-422/SPES-789.pdf',
      'https://extension.msstate.edu/sites/default/files/publications/P3616_web.pdf',
      'https://extension.missouri.edu/publications/g6201/2',
    ],
  },
  rutabaga: {
    cropId: 'rutabaga',
    defaultMethod: 'direct',
    // ends: Iowa.
    ends: 'picked',
    methods: {
      direct: {
        // A fall crop, so counted from first frost: Illinois says it is best grown that way, and
        // Maryland finds a spring crop impractical there. USU says both fall only and spring in cooler
        // places. min: Illinois ('about 100 days before'). ideal: Maryland ('at least 90 days
        // before'), nearer the midpoint than Illinois's 100, each named once. max: USU (sow 75 days
        // before maturity, itself 2 to 3 weeks after first frost: 54 days before at the latest). USU's
        // figure is for early-maturing cultivars, so it sets no ideal.
        outdoor: { anchor: 'first-frost', weeks: { min: -100 / 7, ideal: -90 / 7, max: -54 / 7 } },
        // first, min: Utah. ideal: Kansas State, Mississippi, Maryland, and 4 more. max: Kansas
        // State and Alabama.
        // lasts: Penn State.
        picking: {
          first: { min: 60, ideal: 90, max: 120 },
          lasts: { min: 21, ideal: 21, max: 21 },
        },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/rutabagas-and-turnips-in-the-garden',
      'https://extension.illinois.edu/gardening/turnip',
      'https://extension.umd.edu/sites/extension.umd.edu/files/2021-03/Radishes.pdf',
      'https://yardandgarden.extension.iastate.edu/how-to/vegetable-harvest-guide',
      'https://bookstore.ksre.ksu.edu/download/vegetable-garden-planting-guide-revised_MF315',
      'https://extension.msstate.edu/lawn-and-garden/vegetable-gardens/planting-guide',
      'https://www.aces.edu/blog/topics/lawn-garden/planting-guide-for-home-gardening-in-alabama/',
      'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-seed-planting-guide/@@download/file/Vegetable-Seed-Planting-Guide.pdf',
    ],
  },
  'sweet-potato': {
    cropId: 'sweet-potato',
    defaultMethod: 'plant',
    // ends: Maryland and New England guide.
    ends: 'picked',
    frostTender: true,
    methods: {
      plant: {
        // min: USU ('after the danger of frost is over'). ideal: UNH, Purdue HO-186, Penn State (all
        // name 2 weeks after). max: Purdue HO-136.
        outdoor: { anchor: 'last-frost', weeks: { min: 0, ideal: 2, max: 4 } },
        material: 'slips',
        // first, min: Maryland and Florida. ideal: Utah, Mississippi, Clemson, and 3 more. max:
        // Purdue.
        // lasts: Penn State gives one date for the first and last harvest.
        picking: { first: { min: 85, ideal: 120, max: 170 }, lasts: { min: 0, ideal: 0, max: 0 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/sweet-potatoes-in-the-garden',
      'https://extension.unh.edu/resource/growing-vegetables-when-plant-your-vegetable-garden-fact-sheet',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
      'https://extension.psu.edu/programs/master-gardener/counties/york/vegetable-guides/vegetable-transplanting-guide/@@download/file/Vegetable-Transplanting-Guide.pdf',
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-136-w.html',
      'https://extension.umd.edu/resource/growing-sweet-potatoes-home-garden',
      'https://nevegetable.org/crops/sweet-potato',
      'https://ask.ifas.ufl.edu/publication/VH021',
      'https://extension.msstate.edu/lawn-and-garden/vegetable-gardens/planting-guide',
      'https://hgic.clemson.edu/factsheet/planning-a-garden/',
    ],
  },
  celeriac: {
    cropId: 'celeriac',
    defaultMethod: 'indoors',
    // ends: New England guide.
    ends: 'picked',
    methods: {
      indoors: {
        // min: Cornell ('about 2 weeks before'). ideal, max: Kentucky and the New England guide
        // set out after frost and warn that cold makes it bolt, which for a hardy crop names 0.
        outdoor: { anchor: 'last-frost', weeks: { min: -2, ideal: 0, max: 0 } },
        // Kentucky and the New England guide: 10 to 12 weeks before transplanting.
        weeksIndoors: { min: 10, ideal: 11, max: 12, idealIsMidpoint: true },
        // first, min: New England guide. ideal: Arkansas and Cornell. max: Cornell.
        // lasts: no source, so it is lifted all at once.
        picking: { first: { min: 80, ideal: 110, max: 130 }, lasts: { min: 0, ideal: 0, max: 0 } },
      },
    },
    sources: [
      'https://www.gardening.cornell.edu/homegardening/scene810e.html',
      'https://publications.ca.uky.edu/sites/publications.ca.uky.edu/files/celery.pdf',
      'https://nevegetable.org/crops/celery-and-celeriac',
      'https://www.uaex.uada.edu/publications/PDF/FSA-6080.pdf',
    ],
  },
};
