import { expect, type Locator, type Page, test } from '@playwright/test';

/** Placing plants by hand with a season plan open, through the real canvases. */

/** Tomato once, so placing one links to it, and basil twice, so placing one links to neither. */
const ENTRIES = [
  { id: 't', cultivarId: 'tomato', cropId: 'tomato' },
  { id: 'b1', cultivarId: 'basil', cropId: 'basil' },
  { id: 'b2', cultivarId: 'basil', cropId: 'basil', outdoorDate: '2027-06-15' },
];

interface Plant {
  id: string;
  cultivarId: string;
  planEntryId?: string;
  parentId?: string;
  row?: number;
  col?: number;
}

interface Stores {
  __gardenStore?: {
    getState(): {
      garden: { plantings: Plant[]; nursery: { seedlings: Plant[] } };
      setCollection(collection: { id: string }[]): void;
    };
  };
  __uiStore?: { getState(): { gardenZoom: number; gardenPanX: number; gardenPanY: number } };
}

/** Opens a fixture with the plan above, and tomato and basil in the palette. */
async function open(page: Page, query: string) {
  await page.clock.setFixedTime(new Date(2027, 0, 1));
  await page.addInitScript((entries) => {
    const climate = {
      source: 'typed',
      hemisphere: 'north',
      zone: '6b',
      lastFrost: '04-20',
      firstFrost: '10-14',
      frostPattern: 'seasonal',
    };
    const plan = { id: 'p', version: 1, name: '2027 plan', year: 2027, orderLeadWeeks: 3 };
    localStorage.setItem('garden-planner-plans/p', JSON.stringify({ ...plan, climate, entries }));
  }, ENTRIES);
  await page.goto(`./?${query}`);
  await page.waitForSelector('[data-canvas-ready="true"]');
  await page.waitForFunction(() => {
    const { __gardenStore, __uiStore } = window as unknown as Stores;
    return __gardenStore && __uiStore;
  });
  await page.evaluate(() =>
    (window as unknown as Stores).__gardenStore
      ?.getState()
      .setCollection([{ id: 'tomato' }, { id: 'basil' }]),
  );
}

const paletteRow = (page: Page, name: string) =>
  page.locator('[class*="_row_"]', { hasText: new RegExp(`^${name}$`) });

async function drag(page: Page, row: Locator, to: { x: number; y: number }) {
  await row.hover();
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

/** What a gesture adds: the plants, or seedlings, there are after it and weren't before. */
async function added(page: Page, kind: 'plantings' | 'seedlings', gesture: () => Promise<void>) {
  const all = () =>
    page.evaluate((kind) => {
      const { garden } = (window as unknown as Required<Stores>).__gardenStore.getState();
      return kind === 'plantings' ? garden.plantings : garden.nursery.seedlings;
    }, kind);
  const before = new Set((await all()).map((p) => p.id));
  await gesture();
  await expect.poll(async () => (await all()).length).toBeGreaterThan(before.size);
  return (await all()).filter((p) => !before.has(p.id));
}

test('links a plant dragged into a bed to the only entry for its cultivar', async ({ page }) => {
  await open(page, 'fixture=garden-mixed');
  const canvas = (await page.locator('[data-canvas-ready="true"]').boundingBox())!;
  const readView = () =>
    page.evaluate(() => {
      const ui = (window as unknown as Required<Stores>).__uiStore.getState();
      return { zoom: ui.gardenZoom, x: ui.gardenPanX, y: ui.gardenPanY };
    });
  // The store's zoom is 1 until the canvas has fitted the garden.
  await expect.poll(async () => (await readView()).zoom).toBeGreaterThan(1);
  const view = await readView();
  // The middle of the raised bed, in feet.
  const bed = {
    x: canvas.x + view.x + 4 * view.zoom,
    y: canvas.y + view.y + 14 * view.zoom,
  };

  const [tomato] = await added(page, 'plantings', () =>
    drag(page, paletteRow(page, 'Tomato'), bed),
  );
  expect(tomato).toMatchObject({ cultivarId: 'tomato', parentId: 'struct-1', planEntryId: 't' });

  const [basil] = await added(page, 'plantings', () => drag(page, paletteRow(page, 'Basil'), bed));
  expect(basil).toMatchObject({ cultivarId: 'basil', parentId: 'struct-1' });
  expect(basil).not.toHaveProperty('planEntryId');
});

test('links seedlings sown by click, by dragging to a cell, and by filling a row', async ({
  page,
}) => {
  await open(page, 'fixture=nursery-with-seedlings&mode=nursery');
  const canvas = (await page.locator('[data-canvas-ready="true"]').boundingBox())!;
  // The fixture's tray, fitted to the canvas as computeFitView does, in inches.
  const tray = { width: 7.3, height: 5.1, pitch: 1.1, border: 0.35 };
  const fit = Math.min(canvas.width / tray.width, canvas.height / tray.height) * 0.85;
  const scale = Math.min(100, fit);
  const at = (row: number, col: number) => ({
    x: canvas.x + (canvas.width - tray.width * fit) / 2 + (tray.border + col * tray.pitch) * scale,
    y:
      canvas.y + (canvas.height - tray.height * fit) / 2 + (tray.border + row * tray.pitch) * scale,
  });
  const cell = (row: number, col: number) => at(row + 0.5, col + 0.5);

  const tomato = paletteRow(page, 'Tomato');
  await tomato.click();
  const clicked = await added(page, 'seedlings', () =>
    page.mouse.click(cell(0, 4).x, cell(0, 4).y),
  );
  expect(clicked).toMatchObject([{ cultivarId: 'tomato', row: 0, col: 4, planEntryId: 't' }]);
  await page.keyboard.press('Escape');

  // The gutter that fills a row is just left of its first cell.
  const filled = await added(page, 'seedlings', () => drag(page, tomato, at(2.5, -0.25)));
  expect(filled).toHaveLength(6);
  for (const seedling of filled) expect(seedling).toMatchObject({ row: 2, planEntryId: 't' });

  const [basil] = await added(page, 'seedlings', () =>
    drag(page, paletteRow(page, 'Basil'), cell(3, 1)),
  );
  expect(basil).toMatchObject({ cultivarId: 'basil', row: 3, col: 1 });
  expect(basil).not.toHaveProperty('planEntryId');
});
