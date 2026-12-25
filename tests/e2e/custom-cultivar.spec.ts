import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { PNG } from 'pngjs';

/** A garden file whose collection holds a cultivar eric doesn't ship, through a real canvas. */

// A color nothing else on the canvas has.
const PINK = '#ff00aa';

const MINE = {
  id: 'tomato.mine',
  speciesId: 'tomato',
  name: 'Tomato, Mine',
  category: 'fruits',
  taxonomicName: 'Solanum lycopersicum',
  variety: 'Mine',
  color: PINK,
  footprintFt: 2,
  spacingFt: 3,
  heightFt: 5,
  climber: true,
  iconImage: null,
  iconBgColor: null,
  seedStarting: { startable: true, cellSize: 'small', notes: 'Saved from Aunt Rose.' },
};

/** The mixed fixture with one plant, of the custom cultivar, or none. */
function gardenFile(name: string, planted: boolean) {
  const garden = JSON.parse(
    readFileSync(new URL('../visual/fixtures/garden-mixed.garden', import.meta.url), 'utf8'),
  );
  garden.name = name;
  garden.collection = planted ? [{ id: 'basil' }, MINE] : [];
  garden.plantings = planted
    ? [
        {
          id: 'mine-1',
          parentId: 'zone-1',
          cultivarId: MINE.id,
          x: 3,
          y: 2,
          label: 'Mine',
          icon: null,
        },
      ]
    : [];
  return { name: `${name}.garden`, mimeType: 'application/json', buffer: text(garden) };
}
const text = (garden: unknown) => Buffer.from(JSON.stringify(garden));

/** Loads a file. `useIts` takes its collection in place of the open one, which the app asks about. */
async function load(page: Page, file: ReturnType<typeof gardenFile>, useIts = false) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await (await chooser).setFiles(file);
  if (useIts) await page.getByRole('button', { name: "Use the file's collection" }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window.__gardenStore.getState().garden as unknown as { name: string }).name,
      ),
    )
    .toBe(file.name.replace('.garden', ''));
}

/** Pixels of the custom cultivar's color on the canvas. */
async function pinkPixels(page: Page) {
  const { data } = PNG.sync.read(
    await page.locator('[data-canvas-container] canvas').first().screenshot(),
  );
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 240 && data[i + 1] < 40 && Math.abs(data[i + 2] - 0xaa) < 25) count++;
  }
  return count;
}

async function save(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  return JSON.parse(readFileSync(await (await download).path(), 'utf8'));
}

test('opens, draws, saves, undoes, and reopens a custom cultivar, and leaves it behind', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('garden-planner-welcome-seen', '1'));
  await page.goto('./');
  await page.waitForSelector('[data-canvas-ready="true"]');
  await load(page, gardenFile('Rose', true));

  await expect.poll(() => pinkPixels(page)).toBeGreaterThan(500);
  await page.screenshot({ path: 'test-results/deferred-b-custom-cultivar.png' });
  const first = await save(page);
  expect(first.collection).toEqual([{ id: 'basil' }, MINE]);

  // Undo puts the plant back as it was.
  await page.evaluate(() =>
    (
      window.__gardenStore.getState() as unknown as { removePlanting(id: string): void }
    ).removePlanting('mine-1'),
  );
  await expect.poll(() => pinkPixels(page)).toBe(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => pinkPixels(page)).toBeGreaterThan(500);
  expect(await save(page)).toEqual(first);

  // The browser's own copy.
  await page.reload();
  await page.waitForSelector('[data-canvas-ready="true"]');
  await expect.poll(() => pinkPixels(page)).toBeGreaterThan(500);
  expect(await save(page)).toEqual(first);

  // Another garden, with its own collection.
  await load(page, gardenFile('Plain', false), true);
  await expect.poll(() => pinkPixels(page)).toBe(0);
  expect(JSON.stringify(await save(page))).not.toContain(MINE.id);
  await page.reload();
  await page.waitForSelector('[data-canvas-ready="true"]');
  expect(JSON.stringify(await save(page))).not.toContain(MINE.id);

  // The saved file, reopened.
  await load(page, { name: 'Rose.garden', mimeType: 'application/json', buffer: text(first) });
  await expect.poll(() => pinkPixels(page)).toBeGreaterThan(500);
  expect(await save(page)).toEqual(first);
});
