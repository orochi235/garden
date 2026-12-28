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
  plantedOn?: string;
  parentId?: string;
  row?: number;
  col?: number;
}

interface Stores {
  __gardenStore?: {
    getState(): {
      garden: {
        plantings: Plant[];
        nursery: { seedlings: Plant[]; trays: { slots: { state: string }[] }[] };
      };
      setCollection(collection: { id: string }[]): void;
    };
  };
  __uiStore?: {
    getState(): {
      gardenZoom: number;
      gardenPanX: number;
      gardenPanY: number;
      selectedIds: string[];
      appMode: string;
      setSelection(ids: string[]): void;
    };
  };
}

/** Opens a fixture with a plan of these entries, and tomato and basil in the palette. */
async function open(page: Page, query: string, entries: object[] = ENTRIES) {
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
  }, entries);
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

/** The plan's rows, at the top of the palette. */
const planRows = (page: Page, name: string) =>
  page
    .getByRole('list', { name: '2027 plan' })
    .getByRole('listitem')
    .filter({ has: page.getByText(name, { exact: true }) });

/** The part of a tray view's row that arms it, beside its "Place…". */
const armButton = (row: Locator) => row.getByRole('button', { name: /^(?!Place )/ });

/** The middle of the raised bed in the garden-mixed fixture. */
async function bedMiddle(page: Page) {
  const canvas = (await page.locator('[data-canvas-ready="true"]').boundingBox())!;
  const readView = () =>
    page.evaluate(() => {
      const ui = (window as unknown as Required<Stores>).__uiStore.getState();
      return { zoom: ui.gardenZoom, x: ui.gardenPanX, y: ui.gardenPanY };
    });
  // The store's zoom is 1 until the canvas has fitted the garden.
  await expect.poll(async () => (await readView()).zoom).toBeGreaterThan(1);
  const view = await readView();
  // The bed's middle is at 4 by 14 feet.
  return {
    x: canvas.x + view.x + 4 * view.zoom,
    y: canvas.y + view.y + 14 * view.zoom,
  };
}

/** Finds points in the nursery-with-seedlings fixture's tray, by row and column. */
async function trayPoints(page: Page) {
  const canvas = (await page.locator('[data-canvas-ready="true"]').boundingBox())!;
  // The tray, fitted to the canvas as computeFitView does, in inches.
  const tray = { width: 7.3, height: 5.1, pitch: 1.1, border: 0.35 };
  const fit = Math.min(canvas.width / tray.width, canvas.height / tray.height) * 0.85;
  const scale = Math.min(100, fit);
  const at = (row: number, col: number) => ({
    x: canvas.x + (canvas.width - tray.width * fit) / 2 + (tray.border + col * tray.pitch) * scale,
    y:
      canvas.y + (canvas.height - tray.height * fit) / 2 + (tray.border + row * tray.pitch) * scale,
  });
  return { at, cell: (row: number, col: number) => at(row + 0.5, col + 0.5) };
}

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
  const bed = await bedMiddle(page);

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
  const { at, cell } = await trayPoints(page);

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

test('links a plant dragged from the second of two sowings to that one', async ({ page }) => {
  await open(page, 'fixture=garden-mixed');
  const bed = await bedMiddle(page);
  const basil = planRows(page, 'Basil');
  await expect(basil).toHaveCount(2);

  const [plant] = await added(page, 'plantings', () => drag(page, basil.nth(1), bed));
  expect(plant).toMatchObject({ cultivarId: 'basil', parentId: 'struct-1', planEntryId: 'b2' });
  await expect(basil.nth(1)).toContainText('1 planned in Raised Bed');
});

test('sows from a plan row armed by click, by Enter, and by Space', async ({ page }) => {
  await open(page, 'fixture=nursery-with-seedlings&mode=nursery');
  const { cell } = await trayPoints(page);
  const tomato = armButton(planRows(page, 'Tomato'));
  const sow = (col: number) =>
    added(page, 'seedlings', () => page.mouse.click(cell(3, col).x, cell(3, col).y));

  await tomato.click();
  await expect(tomato).toHaveAttribute('aria-pressed', 'true');
  expect(await sow(0)).toMatchObject([{ cultivarId: 'tomato', row: 3, col: 0, planEntryId: 't' }]);

  // The second basil, so that it is the row's own entry that is linked.
  const basil = armButton(planRows(page, 'Basil').nth(1));
  for (const [i, key] of ['Enter', 'Space'].entries()) {
    await page.keyboard.press('Escape');
    for (const row of [tomato, basil]) await expect(row).toHaveAttribute('aria-pressed', 'false');
    await basil.focus();
    await page.keyboard.press(key);
    await expect(basil).toHaveAttribute('aria-pressed', 'true');
    expect(await sow(i + 1)).toMatchObject([{ cultivarId: 'basil', planEntryId: 'b2' }]);
  }
});

async function tabTo(page: Page, target: Locator, presses = 40) {
  for (let i = 0; i < presses; i++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Tab never reached it');
}

test('places several of a crop by keyboard alone', async ({ page }) => {
  await open(page, 'fixture=garden-mixed');
  const place = page.getByRole('button', { name: 'Place Tomato…' });
  // Where Tab enters the page from the address bar, which a test can't do.
  await page.getByRole('button').first().focus();
  await tabTo(page, place);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Place Tomato' });
  const bed = dialog.getByRole('combobox', { name: 'Bed' });
  await expect(bed).toBeFocused();
  // Typing a name picks it, as in any menu.
  await page.keyboard.type('Sunny');
  await expect(bed.locator('option:checked')).toHaveText(/^Sunny Patch \(\d+ fit\)$/);
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('spinbutton', { name: 'How many' })).toBeFocused();
  // The field is selected as Tab enters it, so typing replaces what it holds.
  await page.keyboard.type('3');
  await expect(dialog.getByRole('button', { name: 'Place 3' })).toBeVisible();

  const tomatoes = await added(page, 'plantings', () => page.keyboard.press('Enter'));
  expect(tomatoes).toHaveLength(3);
  for (const tomato of tomatoes) {
    expect(tomato).toMatchObject({ cultivarId: 'tomato', parentId: 'zone-1', planEntryId: 't' });
  }
  await expect(dialog).toBeHidden();
  await expect(place).toBeFocused();
  // The two there before have no link of their own, and belong to the only tomato in the plan.
  await expect(planRows(page, 'Tomato')).toContainText('5 planned in Sunny Patch');

  // One undo takes back all three.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(planRows(page, 'Tomato')).toContainText('2 planned in Sunny Patch');
});

const selected = (page: Page) =>
  page.evaluate(
    () => (window as unknown as Required<Stores>).__uiStore.getState().selectedIds as string[],
  );

/** What two presses of Tab select, one after the other. */
async function tabTwice(page: Page) {
  const seen: string[][] = [];
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('Tab');
    seen.push(await selected(page));
  }
  return seen;
}

test('cycles the selection with Tab after a click on the canvas or a button', async ({ page }) => {
  await open(page, 'fixture=garden-mixed');
  const bed = await bedMiddle(page);
  const onlyOnes = (seen: string[][]) => {
    expect(seen.map((ids) => ids.length)).toEqual([1, 1]);
    expect(seen[0]).not.toEqual(seen[1]);
  };
  await page.evaluate(() =>
    (
      window as unknown as { __uiStore: { getState(): { setActiveLayer(l: string): void } } }
    ).__uiStore
      .getState()
      .setActiveLayer('plantings'),
  );

  // A new page, with nothing focused, where Tab is the way to the controls.
  expect(await tabTwice(page)).toEqual([[], []]);
  await expect(page.locator('body')).not.toBeFocused();

  // Bare ground, inside the garden and clear of its beds.
  const view = await page.evaluate(
    () => (window as unknown as Required<Stores>).__uiStore.getState().gardenZoom,
  );
  await page.mouse.click(bed.x + 5 * view, bed.y);
  await expect(page.locator('canvas:focus, :focus canvas')).not.toHaveCount(0);
  expect(await selected(page)).toEqual([]);
  onlyOnes(await tabTwice(page));

  await page.getByRole('button', { name: 'Select' }).first().click();
  onlyOnes(await tabTwice(page));
});

test('goes on from the canvas with Tab when the keyboard reached it', async ({ page }) => {
  await open(page, 'fixture=garden-mixed');
  await bedMiddle(page);
  await page.getByRole('button').first().focus();
  const canvasFocused = () =>
    page.evaluate(() => {
      const { activeElement } = document;
      return activeElement?.tagName === 'CANVAS' || !!activeElement?.querySelector('canvas');
    });
  const focused: boolean[] = [];
  for (let i = 0; i < 80 && !focused.at(-1); i++) {
    await page.keyboard.press('Tab');
    focused.push(await canvasFocused());
  }
  expect(focused.at(-1)).toBe(true);
  await page.keyboard.press('Tab');
  expect(await canvasFocused()).toBe(false);
  expect(await selected(page)).toEqual([]);
});

test('leaves the palette in reach of a long plan', async ({ page }) => {
  const entries = Array.from({ length: 30 }, (_, i) => ({ ...ENTRIES[0], id: `t${i}` }));
  const heightOf = async (locator: Locator) => (await locator.boundingBox())!.height;
  for (const query of ['fixture=garden-mixed', 'fixture=nursery-with-seedlings&mode=nursery']) {
    await page.setViewportSize({ width: 1280, height: 600 });
    await open(page, query, entries);
    const rows = planRows(page, 'Tomato');
    await expect(rows).toHaveCount(30);
    const palette = page.locator('[class*="_scrollArea_"]');
    const editCollection = page.getByRole('button', { name: 'Edit collection…' });
    expect(await heightOf(page.getByRole('region', { name: 'Season plan' }))).toBeGreaterThan(100);
    expect(await heightOf(palette)).toBeGreaterThan(100);
    await expect(editCollection).toBeInViewport({ ratio: 1 });

    // Too short for all of it at once, the palette scrolls as a whole.
    await page.setViewportSize({ width: 1280, height: 420 });
    await rows.last().scrollIntoViewIfNeeded();
    await expect(rows.last()).toBeInViewport();
    await editCollection.scrollIntoViewIfNeeded();
    await expect(editCollection).toBeInViewport({ ratio: 1 });
  }
});

/** What is in the beds and trays. */
const contents = (page: Page) =>
  page.evaluate(() => {
    const { __gardenStore, __uiStore } = window as unknown as Required<Stores>;
    const { plantings, nursery } = __gardenStore.getState().garden;
    return {
      view: __uiStore.getState().appMode,
      planned: plantings.filter((p) => !p.plantedOn).length,
      planted: plantings.filter((p) => p.plantedOn).length,
      seedlings: nursery.seedlings.length,
      sownCells: nursery.trays.flatMap((t) => t.slots).filter((s) => s.state === 'sown').length,
    };
  });

/** Opens a garden with two planned tomatoes in its zone, and sows four in a new tray. */
async function sowFour(page: Page) {
  await open(page, 'fixture=garden-mixed');
  await page.getByRole('button', { name: 'Nursery mode' }).click();
  await page.getByRole('button', { name: 'Place Tomato…' }).click();
  await page.getByRole('spinbutton', { name: 'How many' }).fill('4');
  await page.keyboard.press('Enter');
  const before = await contents(page);
  expect(before).toEqual({ view: 'nursery', planned: 6, planted: 0, seedlings: 4, sownCells: 4 });
  return before;
}

const status = (page: Page) => page.getByRole('status').filter({ hasText: /planted in/ });

test('plants a tray out into a bed, shows it, and undoes it', async ({ page }) => {
  const before = await sowFour(page);
  await page.getByRole('button', { name: 'Plant out…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Plant out Tomato (4)' });
  // The bed where the plan has them.
  const bed = dialog.getByRole('combobox', { name: 'Bed' });
  await expect(bed.locator('option:checked')).toHaveText('Sunny Patch (all 4 fit)');
  await bed.selectOption({ label: 'Raised Bed (all 4 fit)' });
  await dialog.getByRole('button', { name: 'Plant out 4' }).click();

  await expect(status(page)).toContainText('4 planted in Raised Bed');
  // It covers no part of the canvas.
  const canvas = (await page.locator('[data-canvas-ready="true"]').boundingBox())!;
  const message = (await page.getByTestId('notice').boundingBox())!;
  expect(message.y).toBeGreaterThanOrEqual(canvas.y + canvas.height);
  const after = { ...before, planted: 4, seedlings: 0, sownCells: 0 };
  expect(await contents(page)).toEqual(after);
  // The tray's button has gone, and the focus is on its panel.
  await expect(page.locator(':focus')).toContainText('Nothing due.');

  await status(page).getByRole('button', { name: 'Show' }).click();
  expect(await contents(page)).toEqual({ ...after, view: 'garden' });
  expect(await selected(page)).toHaveLength(4);
  await expect(status(page)).toBeHidden();
  await expect(page.locator(':focus')).toContainText('Mark as not planted');

  await page.keyboard.press('ControlOrMeta+z');
  expect(await contents(page)).toEqual(before);
});

test('plants out and undoes it by keyboard alone', async ({ page }) => {
  await sowFour(page);
  // By key, because Tab cycles the selection after a click.
  await page.getByRole('button', { name: 'Nursery mode' }).focus();
  await page.keyboard.press('Enter');
  const before = await contents(page);
  await page.getByRole('button').first().focus();
  await tabTo(page, page.getByRole('button', { name: 'Plant out Tomato…' }));
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Plant out Tomato (4)' });
  await expect(dialog.getByRole('combobox', { name: 'Bed' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  // Two took the places planned for them.
  expect(await contents(page)).toEqual({
    view: 'garden',
    planned: 4,
    planted: 4,
    seedlings: 0,
    sownCells: 0,
  });
  await expect(page.getByRole('button', { name: 'Place Tomato…' })).toBeFocused();

  await tabTo(page, status(page).getByRole('button', { name: 'Undo' }), 3);
  await page.keyboard.press('Enter');
  expect(await contents(page)).toEqual(before);
  await expect(status(page)).toBeHidden();
  await expect(page.locator('body')).not.toBeFocused();
});

test('shows a crop from its card, and reaches its plants, by keyboard alone', async ({ page }) => {
  await open(page, 'fixture=garden-mixed');
  await page.getByRole('button', { name: 'Season plan', exact: true }).focus();
  await page.keyboard.press('Enter');
  const show = page.getByRole('button', { name: 'Show Tomato' });
  await show.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Season plan' })).toBeHidden();
  const shown = await selected(page);
  expect(shown).toHaveLength(2);

  await tabTo(page, page.getByRole('button', { name: 'Mark as planted' }), 14);
  expect(await selected(page)).toEqual(shown);
  await page.keyboard.press('Enter');
  expect(await contents(page)).toMatchObject({ planned: 4, planted: 2 });
});

test('moves on with Tab after a dialog is closed from the keyboard', async ({ page }) => {
  await open(page, 'fixture=garden-mixed');
  const opener = page.getByRole('button', { name: 'Season plan', exact: true });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Season plan' });
  await dialog.getByRole('button', { name: 'Close' }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  expect(await tabTwice(page)).toEqual([[], []]);
  await expect(opener).not.toBeFocused();
});

test('selects and deletes only what is in the tray on Cmd+A in the tray view', async ({ page }) => {
  await sowFour(page);
  await page.mouse.click(640, 780);
  await page.keyboard.press('ControlOrMeta+a');
  expect(await selected(page)).toHaveLength(4);
  await page.keyboard.press('Delete');
  expect(await contents(page)).toMatchObject({ view: 'nursery', planned: 6, seedlings: 0 });
  await page.keyboard.press('ControlOrMeta+z');
  expect(await contents(page)).toMatchObject({ view: 'nursery', planned: 6, seedlings: 4 });
});

test('moves one seedling to another cell, and copies it, by keyboard alone', async ({ page }) => {
  await sowFour(page);
  const cells = () =>
    page.evaluate(() => {
      const { garden } = (window as unknown as Required<Stores>).__gardenStore.getState();
      return garden.nursery.seedlings.map((s) => `${s.row},${s.col}`).sort();
    });
  const before = await cells();
  await page.locator('[data-canvas-ready="true"]').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const one = await selected(page);
  expect(one).toHaveLength(1);
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await selected(page)).toHaveLength(2);
  await page.keyboard.press('ArrowRight');
  expect(await selected(page)).toEqual(one);

  await page.keyboard.press('ControlOrMeta+x');
  expect(await cells()).toHaveLength(3);
  await page.keyboard.press('ControlOrMeta+v');
  expect(await cells()).toEqual(before);
  await page.keyboard.press('ControlOrMeta+v');
  expect(await cells()).toHaveLength(5);
  expect(await selected(page)).toHaveLength(1);
  for (let i = 0; i < 3; i++) await page.keyboard.press('ControlOrMeta+z');
  expect(await cells()).toEqual(before);
});

test('does not undo a date that a click on "Undo" saves', async ({ page }) => {
  await sowFour(page);
  await page.getByRole('button', { name: 'Nursery mode' }).click();
  const place = async () => {
    await page.getByRole('button', { name: 'Plant out Tomato…' }).click();
    await page.keyboard.press('Tab');
    await page.keyboard.type('1');
    await page.keyboard.press('Enter');
    await expect(status(page)).toContainText('1 planted in Sunny Patch');
  };
  await place();
  await place();
  const [first] = await page.evaluate(() =>
    (window as unknown as Required<Stores>).__gardenStore
      .getState()
      .garden.plantings.filter((p) => p.plantedOn)
      .map((p) => p.id),
  );
  const plantedOn = () =>
    page.evaluate(
      (id) =>
        (window as unknown as Required<Stores>).__gardenStore
          .getState()
          .garden.plantings.find((p) => p.id === id)?.plantedOn,
      first,
    );
  await page.evaluate(
    (id) => (window as unknown as Required<Stores>).__uiStore.getState().setSelection([id]),
    first,
  );
  await page.getByLabel('Planted date').focus();
  await page.keyboard.type('0412');
  expect(await plantedOn()).toBe('2027-01-01');

  const undo = (await status(page).getByRole('button', { name: 'Undo' }).boundingBox())!;
  await page.mouse.click(undo.x + undo.width / 2, undo.y + undo.height / 2);
  await expect(status(page)).toBeHidden();
  expect(await plantedOn()).toBe('2027-04-12');
  expect(await contents(page)).toMatchObject({ planted: 2, seedlings: 2 });
});

test('ticks off hardening off in the tray, and takes it back', async ({ page }) => {
  await sowFour(page);
  const next = page.getByRole('region', { name: 'Next' });
  const message = page.getByTestId('notice');
  const hardenOff = next.getByRole('checkbox', { name: 'Harden off: Tomato (4)' });
  await hardenOff.click();
  await expect(message).toContainText('4 hardening off: Tomato');
  await expect(hardenOff).toBeHidden();
  await expect(next).toBeFocused();
  await expect(next).toContainText('Transplant outdoors');
  await message.getByRole('button', { name: 'Show' }).click();
  expect(await selected(page)).toHaveLength(4);
  await expect(page.getByLabel('Hardening off since')).toHaveValue('2027-01-01');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.getByLabel('Hardening off since')).toBeHidden();
});

test('ticks off an order by keyboard, and takes it back from the message or the card', async ({
  page,
}) => {
  await open(page, 'fixture=garden-mixed');
  const next = page.getByRole('region', { name: 'Next' });
  const message = page.getByTestId('notice');
  const order = next.getByRole('checkbox', { name: /^Order seeds: Tomato/ });
  await order.focus();
  await page.keyboard.press('Space');
  await expect(message).toContainText('Ordered: Tomato');
  await expect(order).toBeHidden();
  await message.getByRole('button', { name: 'Undo' }).click();
  await expect(message).toBeHidden();
  await order.click();

  // The plan's card says so, and can take it back too.
  await page.getByRole('button', { name: 'Open 2027 plan' }).click();
  const card = page.getByRole('article', { name: 'Tomato' });
  await expect(card).toContainText('Ordered Jan 1');
  await card.getByRole('checkbox', { name: 'Order seeds' }).click();
  await expect(card).not.toContainText('Ordered');
  await page.keyboard.press('Escape');
  await expect(order).toBeVisible();
});
