import { expect, type Page, test } from '@playwright/test';

/** The garden on a chosen date, with peas and then tomatoes in one bed, through the real page. */

interface Plant {
  id: string;
  cultivarId: string;
  parentId: string;
  x: number;
  y: number;
}

interface Stores {
  __gardenStore: {
    getState(): {
      garden: { structures: { id: string; label: string }[]; plantings: Plant[] };
      loadGarden(garden: object): void;
      setCollection(collection: { id: string }[]): void;
    };
  };
  __uiStore: {
    getState(): {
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
