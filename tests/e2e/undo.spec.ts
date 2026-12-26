import { expect, type Page, test } from '@playwright/test';

/** Undo and redo across the garden and tray views, by keyboard, through the real canvases. */

interface Stores {
  __gardenStore: {
    getState(): {
      garden: {
        structures: { id: string; x: number; y: number }[];
        plantings: { id: string; plantedOn?: string }[];
        nursery: { trays: object[]; seedlings: { id: string }[] };
      };
      setCollection(collection: { id: string }[]): void;
      canUndo(): boolean;
      canRedo(): boolean;
    };
  };
  __uiStore: {
    getState(): {
      appMode: string;
      gardenZoom: number;
      gardenPanX: number;
      gardenPanY: number;
      setSelection(ids: string[]): void;
    };
  };
}

const UNDO = 'ControlOrMeta+z';
const REDO = 'ControlOrMeta+Shift+z';

/** Opens a garden with two plants in it and no tray, with tomato in the palette. */
async function open(page: Page) {
  await page.clock.setFixedTime(new Date(2027, 4, 6));
  await page.goto('./?fixture=garden-mixed');
  await page.waitForSelector('[data-canvas-ready="true"]');
  await page.waitForFunction(() => {
    const { __gardenStore, __uiStore } = window as unknown as Partial<Stores>;
    // The store's zoom is 1 until the canvas has fitted the garden.
    return __gardenStore && __uiStore && __uiStore.getState().gardenZoom > 1;
  });
  await page.evaluate(() =>
    (window as unknown as Stores).__gardenStore.getState().setCollection([{ id: 'tomato' }]),
  );
}

const read = (page: Page) =>
  page.evaluate(() => {
    const { __gardenStore, __uiStore } = window as unknown as Stores;
    const store = __gardenStore.getState();
    const { structures, plantings, nursery } = store.garden;
    return {
      view: __uiStore.getState().appMode,
      plantings: plantings.length,
      seedlings: nursery.seedlings.length,
      beds: structures.map(({ x, y }) => [x, y]),
      steps: [store.canUndo(), store.canRedo()],
    };
  });

const canvas = async (page: Page) =>
  (await page.locator('[data-canvas-ready="true"]').boundingBox())!;

/** The middle of the raised bed, which is at 4 by 14 feet. */
async function bedMiddle(page: Page) {
  const box = await canvas(page);
  const view = await page.evaluate(() => (window as unknown as Stores).__uiStore.getState());
  return {
    x: box.x + view.gardenPanX + 4 * view.gardenZoom,
    y: box.y + view.gardenPanY + 14 * view.gardenZoom,
  };
}

/** A cell near the middle of the tray, whose own middle is where four cells meet. */
async function trayCell(page: Page) {
  const box = await canvas(page);
  return { x: box.x + box.width / 2 + 10, y: box.y + box.height / 2 + 10 };
}

const tomato = (page: Page) => page.locator('[class*="_row_"]', { hasText: /^Tomato$/ });

async function hold(page: Page, to: { x: number; y: number }) {
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
}

async function plantTomato(page: Page) {
  const before = (await read(page)).plantings;
  await tomato(page).hover();
  await hold(page, await bedMiddle(page));
  await page.mouse.up();
  await expect.poll(async () => (await read(page)).plantings).toBe(before + 1);
}

/** Goes to the tray view, which starts with an empty tray, and sows one cell. */
async function sowTomato(page: Page) {
  await page.getByRole('button', { name: 'Nursery mode' }).click();
  await page.waitForSelector('[data-canvas-ready="true"]');
  await tomato(page).click();
  const cell = await trayCell(page);
  await page.mouse.click(cell.x, cell.y);
  await expect.poll(async () => (await read(page)).seedlings).toBe(1);
  // Puts down the seed, which would otherwise draw at the pointer.
  await tomato(page).click();
  await page.mouse.move(cell.x + 200, cell.y);
}

test('undoes and redoes a garden change and a tray change from the tray view', async ({ page }) => {
  await open(page);
  const around = ({ x, y }: { x: number; y: number }, width: number, height: number) => ({
    clip: { x: x - width / 2, y: y - height / 2, width, height },
  });
  const { gardenZoom } = await page.evaluate(() =>
    (window as unknown as Stores).__uiStore.getState(),
  );
  const bed = around(await bedMiddle(page), 4 * gardenZoom, 8 * gardenZoom);
  const looks = (clip: typeof bed, as: Buffer) =>
    expect.poll(async () => (await page.screenshot(clip)).equals(as), { timeout: 10_000 });
  /** The picture once the canvas has finished drawing. */
  const settled = async (clip: typeof bed) => {
    let last = await page.screenshot(clip);
    await expect(async () => {
      const before = last;
      await page.waitForTimeout(150);
      last = await page.screenshot(clip);
      expect(last.equals(before)).toBe(true);
    }).toPass();
    return last;
  };
  const bare = await settled(bed);
  await plantTomato(page);
  await looks(bed, bare).toBe(false);
  const { plantings } = await read(page);

  await sowTomato(page);
  const cell = around(await trayCell(page), 80, 80);
  const sown = await settled(cell);

  await page.keyboard.press(UNDO);
  expect(await read(page)).toMatchObject({ view: 'nursery', plantings, seedlings: 0 });
  await looks(cell, sown).toBe(false);

  await page.keyboard.press(UNDO);
  expect(await read(page)).toMatchObject({
    view: 'garden',
    plantings: plantings - 1,
    seedlings: 0,
    steps: [false, true],
  });
  await expect(page.getByRole('button', { name: 'Nursery mode' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await looks(bed, bare).toBe(true);

  await page.keyboard.press(REDO);
  expect(await read(page)).toMatchObject({ view: 'garden', plantings, seedlings: 0 });
  await looks(bed, bare).toBe(false);

  await page.keyboard.press(REDO);
  expect(await read(page)).toMatchObject({
    view: 'nursery',
    plantings,
    seedlings: 1,
    steps: [true, false],
  });
  await page.waitForSelector('[data-canvas-ready="true"]');
  await looks(cell, sown).toBe(true);
});

test('drops what is being dragged when undo leaves for the other view', async ({ page }) => {
  await open(page);
  await plantTomato(page);
  await sowTomato(page);
  await page.getByRole('button', { name: 'Nursery mode' }).click();
  await page.waitForSelector('[data-canvas-ready="true"]');
  const before = await read(page);
  const undone = { ...before, view: 'nursery', seedlings: 0, steps: [true, true] };

  // The bed itself. The plant is in its first place, at a corner.
  const bed = await bedMiddle(page);
  const { gardenZoom } = await page.evaluate(() =>
    (window as unknown as Stores).__uiStore.getState(),
  );
  await page.mouse.move(bed.x, bed.y + gardenZoom);
  await hold(page, { x: bed.x + 5 * gardenZoom, y: bed.y });
  await page.keyboard.press(UNDO);
  await page.waitForSelector('[data-canvas-ready="true"]');
  await page.mouse.move(bed.x, bed.y, { steps: 3 });
  await page.mouse.up();
  expect(await read(page)).toEqual(undone);

  // A plant from the garden's palette, over the garden and then over the tray.
  await page.keyboard.press(REDO);
  await page.getByRole('button', { name: 'Nursery mode' }).click();
  await page.waitForSelector('[data-canvas-ready="true"]');
  await tomato(page).hover();
  await hold(page, bed);
  await page.keyboard.press(UNDO);
  await page.waitForSelector('[data-canvas-ready="true"]');
  const cell = await trayCell(page);
  await page.mouse.move(cell.x, cell.y, { steps: 3 });
  await page.mouse.up();
  expect(await read(page)).toEqual(undone);

  // A seedling, dragged as the garden change is undone.
  await page.keyboard.press(REDO);
  await page.keyboard.press(UNDO);
  await page.mouse.move(cell.x, cell.y);
  await hold(page, { x: cell.x + 100, y: cell.y });
  await page.keyboard.press(UNDO);
  await page.waitForSelector('[data-canvas-ready="true"]');
  await page.mouse.up();
  expect(await read(page)).toEqual({
    ...before,
    plantings: before.plantings - 1,
    seedlings: 0,
    steps: [false, true],
  });
});

test('takes back a date being typed before the tray change made earlier', async ({ page }) => {
  await open(page);
  await sowTomato(page);
  await page.getByRole('button', { name: 'Nursery mode' }).click();
  const plantedOn = () =>
    page.evaluate(() => {
      const { garden } = (window as unknown as Stores).__gardenStore.getState();
      return garden.plantings.find((p) => p.id === 'planting-1')?.plantedOn;
    });
  await page.evaluate(() =>
    (window as unknown as Stores).__uiStore.getState().setSelection(['planting-1']),
  );
  await page.getByRole('button', { name: 'Mark as planted' }).click();
  await page.getByLabel('Planted date').focus();
  await page.keyboard.type('0412');
  await expect(page.getByLabel('Planted date')).toHaveValue('2027-04-12');
  expect(await plantedOn()).toBe('2027-05-06');

  await page.keyboard.press(UNDO);
  expect(await plantedOn()).toBe('2027-05-06');
  await page.keyboard.press(UNDO);
  expect(await plantedOn()).toBeUndefined();
  expect(await read(page)).toMatchObject({ view: 'garden', seedlings: 1 });
  await page.keyboard.press(UNDO);
  expect(await read(page)).toMatchObject({ view: 'nursery', seedlings: 0, steps: [false, true] });
  for (let i = 0; i < 3; i++) await page.keyboard.press(REDO);
  expect(await plantedOn()).toBe('2027-04-12');
});
