import { expect, type Locator, type Page, test } from '@playwright/test';

/** The garden on a chosen date, with peas and then tomatoes in one bed, through the real page. */

interface Plant {
  id: string;
  cultivarId: string;
  parentId: string;
  x: number;
  y: number;
  plantedOn?: string;
  outOn?: string;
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
      garden: { structures: Bed[]; plantings: Plant[]; nursery: { seedlings: object[] } };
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

type Placed = Pick<Plant, 'cultivarId' | 'x'> & Partial<Plant>;

/** One of each crop, clear of the other. */
const PLANTS: Placed[] = [
  { cultivarId: 'peas', x: 1 },
  { cultivarId: 'tomato', x: 2.5 },
];

/** Opens a garden with these plants in its bed, called for their crops, on Jan 1, 2027 or another day. */
async function open(page: Page, plants = PLANTS, today = new Date(2027, 0, 1)) {
  await page.clock.setFixedTime(today);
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
  await page.evaluate((plants) => {
    const { __gardenStore, __uiStore } = window as unknown as Stores;
    const { garden, loadGarden, setCollection } = __gardenStore.getState();
    const bed = garden.structures.find((s) => 'container' in s && s.container);
    if (!bed) throw new Error('The fixture has no bed.');
    const plantings = plants.map((p) => ({
      id: p.cultivarId,
      parentId: bed.id,
      y: 1.5,
      label: '',
      ...p,
    }));
    loadGarden({ ...garden, plantings });
    setCollection([{ id: 'peas' }, { id: 'tomato' }]);
    __uiStore.getState().setActiveLayer('plantings');
  }, plants);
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

const plantings = (page: Page) =>
  page.evaluate(() => (window as unknown as Stores).__gardenStore.getState().garden.plantings);

/** The crops that select all finds, which is what the date shows, and how many of each. */
async function cropsShown(page: Page) {
  await page.keyboard.press('ControlOrMeta+a');
  const ids = new Set(await selected(page));
  const counts: Record<string, number> = {};
  for (const { id, cultivarId } of await plantings(page)) {
    if (ids.has(id)) counts[cultivarId] = (counts[cultivarId] ?? 0) + 1;
  }
  return counts;
}

/** Fills the first bed, which the dialog starts on, from the crop's "Place…", with `press` for each button, and returns how many went in. */
async function fillBed(page: Page, crop: string, press: (button: Locator) => Promise<void>) {
  await press(page.getByRole('button', { name: `Place ${crop}…` }));
  const dialog = page.getByRole('dialog', { name: `Place ${crop}` });
  const option = dialog.locator('option:checked');
  await expect(option).toHaveText(/^Raised Bed 1 \(\d+ fit\)$/);
  const room = Number(/\((\d+) fit\)/.exec((await option.textContent()) ?? '')?.[1]);
  await dialog.getByRole('spinbutton', { name: 'How many' }).fill(String(room));
  await press(dialog.getByRole('button', { name: `Place ${room}` }));
  await expect(dialog).toBeHidden();
  return room;
}

const byMouse = (button: Locator) => button.click();
const byKeyboard = async (button: Locator) => {
  await button.focus();
  await button.press('Enter');
};
for (const [how, press] of [
  ['by mouse', byMouse],
  ['by keyboard', byKeyboard],
] as const) {
  test(`fills one bed with peas and then tomatoes, and steps through them, ${how}`, async ({
    page,
  }) => {
    // Room for tomatoes in an empty bed, to compare.
    await open(page, []);
    const tomatoes = await fillBed(page, 'Tomato', press);
    await page.keyboard.press('ControlOrMeta+z');
    const peas = await fillBed(page, 'Peas', press);
    expect(peas).toBeGreaterThan(tomatoes);
    expect(await fillBed(page, 'Tomato', press)).toBe(tomatoes);

    await press(page.getByRole('button', { name: 'On a date' }));
    expect(await cropsShown(page)).toEqual({});
    const next = page.getByRole('button', { name: 'Next change' });
    await press(next);
    expect(await date(page)).toBe('2027-03-23');
    expect(await cropsShown(page)).toEqual({ peas });
    await press(next);
    expect(await date(page)).toBe('2027-06-08');
    expect(await cropsShown(page)).toEqual({ tomato: tomatoes });
    await press(page.getByRole('button', { name: 'Previous change' }));
    expect(await cropsShown(page)).toEqual({ peas });
    await press(page.getByRole('button', { name: 'Whole season' }));
    expect(await cropsShown(page)).toEqual({ peas, tomato: tomatoes });
  });
}

const seedlings = (page: Page) =>
  page.evaluate(
    () => (window as unknown as Stores).__gardenStore.getState().garden.nursery.seedlings.length,
  );
const notice = (page: Page) => page.getByTestId('notice');

test('says that plants set out are hidden, and undoes it with the seedlings back', async ({
  page,
}) => {
  await open(page, [], new Date(2027, 5, 10));
  await page.getByRole('button', { name: 'Nursery mode' }).click();
  await page.getByRole('button', { name: 'Place Tomato…' }).click();
  await page.getByRole('spinbutton', { name: 'How many' }).fill('4');
  await page.keyboard.press('Enter');
  await expect.poll(() => seedlings(page)).toBe(4);
  await page.getByRole('button', { name: 'Nursery mode' }).click();

  await page.getByRole('button', { name: 'On a date' }).click();
  await page.getByLabel('Date shown').fill('2027-03-01');
  await page.getByLabel('Date shown').press('Enter');
  await page.getByRole('button', { name: 'Plant out Tomato…' }).click();
  await page.getByRole('button', { name: 'Plant out 4', exact: true }).click();
  await expect(notice(page)).toContainText(/4 planted in .*\. They aren't shown on Mar 1\./);
  expect(await seedlings(page)).toBe(0);

  await notice(page).getByRole('button', { name: 'Undo' }).click();
  expect(await seedlings(page)).toBe(4);
  expect(await plantings(page)).toEqual([]);

  // Once more, to see them.
  await page.getByRole('button', { name: 'Plant out Tomato…' }).click();
  await page.getByRole('button', { name: 'Plant out 4', exact: true }).click();
  await notice(page).getByRole('button', { name: 'Show' }).click();
  expect(await date(page)).toBeNull();
  expect(await selected(page)).toHaveLength(4);
});

test('points out peas still standing where tomatoes go, and marks them finished', async ({
  page,
}) => {
  const peas = { cultivarId: 'peas', x: 1, plantedOn: '2027-03-23', outOn: '2027-06-20' };
  await open(page, [peas, { cultivarId: 'tomato', x: 1 }], new Date(2027, 5, 10));
  await page.evaluate(() => {
    const { __gardenStore, __uiStore } = window as unknown as Stores;
    const [plant] = __gardenStore.getState().garden.plantings;
    __uiStore.getState().setSelection([plant.parentId]);
  });
  const list = page.getByRole('region', { name: 'In the same place at once' });
  await expect(list).toContainText('Peas and Tomato, Jun 8 – Jun 20');
  const mark = page.getByRole('button', { name: /^Mark \d+ as planted$/ });
  await expect(mark).toBeHidden();
  await list.getByRole('button', { name: 'Mark as finished: Peas' }).click();
  await expect(list).toBeHidden();
  await expect(notice(page)).toContainText('1 finished: Peas');
  expect((await plantings(page))[0].outOn).toBe('2027-06-10');
  await expect(mark).toHaveText('Mark 1 as planted');

  await notice(page).getByRole('button', { name: 'Undo' }).click();
  await list.getByRole('button', { name: /^Peas and Tomato/ }).click();
  expect(await selected(page)).toEqual(['peas', 'tomato']);
});
