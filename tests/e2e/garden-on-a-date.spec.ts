import { expect, type Page, test } from '@playwright/test';

/** The garden on a chosen date, with peas and then tomatoes in one bed, through the real page. */

interface Plant {
  id: string;
  cultivarId: string;
  parentId: string;
  x: number;
  y: number;
}

interface Bed {
  id: string;
  label: string;
  x: number;
  y: number;
}

interface Stores {
  __gardenStore: {
    getState(): {
      garden: { structures: Bed[]; plantings: Plant[] };
      loadGarden(garden: object): void;
      setCollection(collection: { id: string }[]): void;
    };
  };
  __uiStore: {
    getState(): {
      gardenZoom: number;
      gardenPanX: number;
      gardenPanY: number;
      gardenDate: string | null;
      selectedIds: string[];
      setSelection(ids: string[]): void;
      setActiveLayer(layer: string): void;
    };
  };
}

/** Peas from Mar 23 to Jun 8, and tomatoes from Jun 8 to Oct 14, as set by hand where need be. */
const ENTRIES = [
  { id: 'p', cultivarId: 'peas', cropId: 'peas', outdoorDate: '2027-03-23', outDate: '2027-06-08' },
  { id: 't', cultivarId: 'tomato', cropId: 'tomato', outdoorDate: '2027-06-08' },
];

/** Opens a garden with one of each crop in its bed, both planned, on Jan 1, 2027. */
async function open(page: Page) {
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
  await page.goto('./?garden=garden-mixed');
  await page.waitForSelector('[data-canvas-ready="true"]');
  await page.waitForFunction(() => {
    const { __gardenStore, __uiStore } = window as unknown as Partial<Stores>;
    return __gardenStore && __uiStore;
  });
  await page.evaluate(() => {
    const { __gardenStore, __uiStore } = window as unknown as Stores;
    const { garden, loadGarden, setCollection } = __gardenStore.getState();
    const bed = garden.structures.find((s) => 'container' in s && s.container);
    if (!bed) throw new Error('The fixture has no bed.');
    const plant = (id: string, x: number) => ({
      id,
      cultivarId: id,
      parentId: bed.id,
      x,
      y: 1.5,
      label: '',
    });
    loadGarden({ ...garden, plantings: [plant('peas', 1), plant('tomato', 2.5)] });
    setCollection([{ id: 'peas' }, { id: 'tomato' }]);
    __uiStore.getState().setActiveLayer('plantings');
  });
}

const date = (page: Page) =>
  page.evaluate(() => (window as unknown as Stores).__uiStore.getState().gardenDate);
const selected = (page: Page) =>
  page.evaluate(() => (window as unknown as Stores).__uiStore.getState().selectedIds);

test('steps through the season by keyboard alone', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'On a date' }).focus();
  await page.keyboard.press('Enter');
  expect(await date(page)).toBe('2027-01-01');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  // Past the parts of the date.
  while (
    !(await page.getByRole('button', { name: 'Next change' }).evaluate((b) => b.matches(':focus')))
  ) {
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');
  expect(await date(page)).toBe('2027-03-23');
  await page.keyboard.press('Enter');
  expect(await date(page)).toBe('2027-06-08');

  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowLeft');
  expect(await date(page)).toBe('2027-06-07');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await date(page)).toBe('2027-06-09');
});

test('selects only what the date shows', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'On a date' }).click();
  await page.getByLabel('Date shown').fill('2027-07-10');
  await page.getByLabel('Date shown').press('Enter');
  expect(await date(page)).toBe('2027-07-10');
  await page.locator('[data-canvas-container]').focus();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('ControlOrMeta+a');
  expect(await selected(page)).toEqual(['tomato']);
  await page.getByRole('button', { name: 'Whole season' }).click();
  expect(await date(page)).toBeNull();
});

/** Where a plant in the garden is on the page. */
const placeOf = (page: Page, id: string) =>
  page.evaluate((plantId) => {
    const { __gardenStore, __uiStore } = window as unknown as Stores;
    const { structures, plantings } = __gardenStore.getState().garden;
    const plant = plantings.find((p) => p.id === plantId);
    const bed = structures.find((s) => s.id === plant?.parentId);
    const canvas = document.querySelector('[data-canvas-container] canvas');
    if (!plant || !bed || !canvas) throw new Error(`No plant ${plantId} on the canvas.`);
    const { gardenZoom: zoom, gardenPanX, gardenPanY } = __uiStore.getState();
    const { left, top } = canvas.getBoundingClientRect();
    return {
      x: left + (bed.x + plant.x) * zoom + gardenPanX,
      y: top + (bed.y + plant.y) * zoom + gardenPanY,
    };
  }, id);

test('puts tomatoes where peas are done by then, and clicks what is drawn on top', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('button', { name: 'On a date' }).click();
  await page.getByLabel('Date shown').fill('2027-07-10');
  await page.getByLabel('Date shown').press('Enter');
  const [from, to] = [await placeOf(page, 'tomato'), await placeOf(page, 'peas')];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (const part of [0.25, 0.5, 0.75, 1]) {
    await page.mouse.move(from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part);
  }
  await page.mouse.up();
  await expect
    .poll(async () => Math.abs((await placeOf(page, 'tomato')).x - to.x))
    .toBeLessThan(from.x - to.x > 40 ? 20 : 10);

  // Both are in one place now, with the tomato on top.
  await page.getByRole('button', { name: 'Whole season' }).click();
  await page.keyboard.press('Escape');
  await page.mouse.click(to.x, to.y);
  await expect.poll(() => selected(page)).toEqual(['tomato']);
  await page.keyboard.down('Alt');
  await page.mouse.click(to.x, to.y);
  await page.mouse.click(to.x, to.y);
  await page.keyboard.up('Alt');
  await expect.poll(() => selected(page)).toEqual(['peas']);
});
