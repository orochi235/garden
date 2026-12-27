import type { CropTiming } from '../types';

export const LEGUMES: Record<string, CropTiming> = {
  peas: {
    cropId: 'peas',
    defaultMethod: 'direct',
    // ends: Iowa, Clemson, and Minnesota.
    ends: 'picked',
    methods: {
      direct: {
        // min: Purdue, Illinois 2019, Montana. ideal: CSU #720, CSU mountain guide, Purdue, Illinois
        // 2017, Illinois 2019, Montana (all name 4 weeks before). max: Montana.
        outdoor: { anchor: 'last-frost', weeks: { min: -6, ideal: -4, max: 3 } },
        // first, min: Maryland, Iowa, and South Dakota. ideal: NC State, Kentucky, Georgia, and 6
        // more. max: Montana.
        // lasts, min: Illinois. max: Utah. ideal: midpoint.
        picking: {
          first: { min: 50, ideal: 60, max: 90 },
          lasts: { min: 7, ideal: 17.5, max: 28, idealIsMidpoint: true },
        },
      },
    },
    sources: [
      'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-186-w.html',
      'https://extension.illinois.edu/blogs/over-garden-fence/2019-03-28-so-when-should-we-sow',
      'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.colostate.edu/resource/vegetable-gardening-in-the-mountains/',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
      'https://yardandgarden.extension.iastate.edu/how-to/late-season-harvest-vegetable-garden',
      'https://hgic.clemson.edu/factsheet/garden-peas/',
      'https://extension.umn.edu/vegetables/growing-peas',
      'https://extension.umd.edu/resource/growing-green-peas-home-garden',
      'https://yardandgarden.extension.iastate.edu/how-to/growing-peas-iowa',
      'https://extension.sdstate.edu/peas-how-grow-it',
      'https://content.ces.ncsu.edu/central-north-carolina-planting-calendar-for-annual-vegetables-fruits-and-herbs',
      'https://web.archive.org/web/2022/https://www2.ca.uky.edu/agcomm/pubs/id/id128/id128.pdf',
      'https://secure.caes.uga.edu/extension/publications/files/html/c963/C963VegeChart.pdf',
      'https://extension.illinois.edu/gardening-site/peas',
      'https://extension.usu.edu/yardandgarden/research/peas-in-the-garden',
    ],
  },
  bean: {
    cropId: 'bean',
    defaultMethod: 'direct',
    // ends: Minnesota and Iowa.
    ends: 'picked',
    frostTender: true,
    methods: {
      direct: {
        // min: USU, Montana, Maine. ideal: USU planting dates, CSU #720, Maryland (they name the frost
        // date, tying those three at 1 week before, and 0 is nearer the midpoint). max: Illinois 2017
        // (May 10, with frost April 22: 18 days).
        outdoor: { anchor: 'last-frost', weeks: { min: -1, ideal: 0, max: 18 / 7 } },
        // Bush beans. Pole beans bear until frost, by Minnesota, or for 5 to 8 weeks, by others.
        // first, min: Florida. ideal: Maryland, Virginia Tech, Nebraska, and 9 more. max: Iowa and
        // Montana.
        // lasts, min and ideal: Utah, California, and Missouri. max: California.
        picking: { first: { min: 45, ideal: 50, max: 70 }, lasts: { min: 14, ideal: 14, max: 28 } },
      },
    },
    sources: [
      'https://extension.usu.edu/yardandgarden/research/beans-in-the-garden',
      'https://extension-store.montana.edu/montguides/can-i-grow-that-here-vegetable-seed-and-transplant-schedules-for-garden-or-container',
      'https://extension.umaine.edu/gardening/manual/propagation/plant-from-spring-to-fall/',
      'https://extension.usu.edu/yardandgarden/research/suggested-vegetable-planting-dates-for-utah',
      'https://extension.colostate.edu/resource/vegetable-planting-guide/',
      'https://extension.umd.edu/resource/growing-beans-home-garden',
      'https://extension.illinois.edu/blogs/rhonda-ferrees-ilriverhort/2017-04-14-vegetable-planting-dates',
      'https://extension.umn.edu/vegetables/growing-beans',
      'https://yardandgarden.extension.iastate.edu/how-to/late-season-harvest-vegetable-garden',
      'https://floridafresh.ifas.ufl.edu/PlantDetails/Details/2',
      'https://www.pubs.ext.vt.edu/426/426-402/426-402.html',
      'https://lancaster.unl.edu/2021-year-garden-beans',
      'https://yardandgarden.extension.iastate.edu/how-to/vegetable-harvest-guide',
      'https://ccfruitandnuts.ucanr.edu/sites/default/files/2017-08/268012.pdf',
      'https://extension.missouri.edu/news/get-into-a-two-week-planting-schedule',
    ],
  },
};
