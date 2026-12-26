import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';

/** What the app does when the browser won't save, or holds something it can't read. */

const GARDEN = 'garden-planner-autosave';

/** Makes the page's storage refuse every write, as a full one does. */
async function fillStorage(page: Page) {
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
}

test('says so, and keeps running, when the garden cannot be saved', async ({ page }) => {
  await page.goto('./?fixture=garden-mixed');
  await expect(page.getByText('Garden Planner')).toBeVisible();
  await fillStorage(page);
  await page.evaluate(() =>
    (
      window as unknown as {
        __gardenStore: { getState(): { updateGarden(u: { name: string }): void } };
      }
    ).__gardenStore
      .getState()
      .updateGarden({ name: 'Back yard' }),
  );
  const notice = page.getByRole('alert');
  await expect(notice).toContainText("won't save your latest changes to the garden");
  await expect(page.getByText('Garden Planner')).toBeVisible();

  // Still there, and still dismissible, over the season plan, which isn't saved either.
  await page.getByRole('button', { name: 'Season plan', exact: true }).click();
  await expect(notice).toContainText(/garden and season plan “\d+ plan”/);
  await page.screenshot({ path: 'test-results/deferred-fix-unsaved.png' });
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await expect(notice).toBeEmpty();
  await expect(page.getByRole('dialog', { name: 'Season plan' })).toBeVisible();
});

test('keeps a damaged garden until the gardener removes it', async ({ page }) => {
  const half = '{"version":1,"name":"Ros';
  const kept = () => page.evaluate((key) => localStorage.getItem(`${key}-damaged`), GARDEN);
  await page.goto('./');
  await expect(page.getByText('Garden Planner')).toBeVisible();
  await page.evaluate(
    ([key, text]) => {
      localStorage.setItem(key, text);
      localStorage.setItem('garden-planner-welcome-seen', '1');
    },
    [GARDEN, half],
  );
  await page.reload();
  const notice = page.getByRole('alert');
  await expect(notice).toContainText("garden saved in this browser couldn't be read");
  expect(await kept()).toBe(half);

  // It is offered again on the next visit.
  await page.reload();
  await expect(notice).toContainText("garden saved in this browser couldn't be read");
  await page.screenshot({ path: 'test-results/deferred-fix-unreadable-garden.png' });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download it' }).click();
  expect(readFileSync(await (await download).path(), 'utf8')).toBe(half);

  await page.getByRole('button', { name: 'Remove it' }).click();
  await expect(page.getByRole('dialog', { name: 'Remove garden?' })).toBeVisible();
  await page.screenshot({ path: 'test-results/deferred-fix-remove-garden.png' });
  expect(await kept()).toBe(half);
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(notice).toBeEmpty();
  expect(await kept()).toBeNull();
  await page.reload();
  await expect(page.getByText('Garden Planner')).toBeVisible();
  // Past the wait before messages are shown.
  await page.waitForTimeout(500);
  await expect(notice).toBeEmpty();
});

test('offers each unreadable plan for download and removal', async ({ page }) => {
  await page.goto('./?fixture=garden-mixed');
  await page.evaluate(() => {
    localStorage.setItem('garden-planner-plans/a', '{"id":"a","version":2,"name":"Next year"}');
    localStorage.setItem('garden-planner-plans/b', '{"id":"b","version":1,"name":"Broken"}');
  });
  await page.reload();
  await page.getByRole('button', { name: 'Season plan', exact: true }).click();
  // Inside the dialog, where a screen reader can reach it.
  const dialog = page.getByRole('dialog', { name: 'Season plan' });
  const broken = dialog.getByRole('group', { name: /Broken/ });
  await expect(dialog.getByRole('group', { name: /Next year.*newer version/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/deferred-fix-unreadable-plans.png' });
  await broken.getByRole('button', { name: 'Remove it' }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(broken).toHaveCount(0);
  await expect(dialog.getByRole('group', { name: /Next year/ })).toBeVisible();
  expect(
    await page.evaluate(() => [
      localStorage.getItem('garden-planner-plans/a') === null,
      localStorage.getItem('garden-planner-plans/b') === null,
    ]),
  ).toEqual([false, true]);
});

test('names Garden Planner in its messages, and lets a readable kept garden be removed', async ({
  page,
}) => {
  const kept = `${GARDEN}-damaged`;
  const stored = (key: string) => page.evaluate((k) => localStorage.getItem(k), key);
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('garden-planner-welcome-seen', '1'));
  await page.reload();
  await expect.poll(() => stored(GARDEN)).toContain('"default-garden"');
  // Set aside by an older version, and readable by this one. The other is from a newer one.
  await page.evaluate(
    ([from, to]) => {
      const garden = JSON.parse(localStorage.getItem(from) ?? '');
      localStorage.setItem(to, JSON.stringify({ ...garden, name: 'Rose bed' }));
      localStorage.setItem(`${to}-2`, JSON.stringify({ ...garden, name: 'Herbs', version: 2 }));
    },
    [GARDEN, kept],
  );
  await page.reload();
  const readable = page.getByRole('group', { name: /Rose bed.*can be read, but/ });
  await expect(page.getByRole('group', { name: /Herbs/ })).toContainText(
    'is from a newer version of Garden Planner',
  );
  await page.screenshot({ path: 'test-results/deferred-bfix-kept-gardens.png' });
  await readable.getByRole('button', { name: 'Remove it' }).click();
  await expect(page.getByRole('dialog', { name: 'Remove garden?' })).toContainText(
    'can be read, and this may be the only copy',
  );
  await page.screenshot({ path: 'test-results/deferred-bfix-remove-readable.png' });
  expect(await stored(kept)).toContain('Rose bed');
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(readable).toHaveCount(0);
  expect(await stored(kept)).toBeNull();
  expect(await stored(`${kept}-2`)).toContain('Herbs');
});

test('asks which collection to keep, and changes nothing when called off', async ({ page }) => {
  const stored = (key: string) => page.evaluate((k) => localStorage.getItem(k), key);
  const custom = { speciesId: 'tomato', name: 'Mine', category: 'vegetables', color: '#123456' };
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('garden-planner-welcome-seen', '1'));
  await expect.poll(() => stored(GARDEN)).toContain('"default-garden"');
  await page.evaluate(
    (mine) => localStorage.setItem('garden-planner-collection', JSON.stringify(mine)),
    [
      { ...custom, id: 'tomato.mine' },
      { ...custom, id: 'tomato.other' },
    ],
  );
  await page.reload();
  // Opening saves nothing, so the page is asked and not its storage.
  await expect
    .poll(() =>
      page.evaluate(() =>
        JSON.stringify(
          (
            window as unknown as {
              __gardenStore?: { getState(): { garden: { collection: object[] } } };
            }
          ).__gardenStore?.getState().garden.collection,
        ),
      ),
    )
    .toContain('tomato.other');
  // A file whose plant uses its own version of a custom cultivar.
  const garden = JSON.parse((await stored(GARDEN)) ?? '');
  const { scene: _, ...base } = garden;
  const bed = { id: 'bed', type: 'raised-bed', x: 1, y: 1, width: 4, length: 4, zIndex: 0 };
  const plant = { id: 'p', parentId: 'bed', cultivarId: 'tomato.mine', x: 2, y: 2, label: '' };
  const text = JSON.stringify({
    ...base,
    name: 'Rose bed',
    structures: [{ ...bed, label: 'Bed', rotation: 0, parentId: null, container: true }],
    zones: [],
    plantings: [{ ...plant, icon: null }],
    collection: [{ ...custom, id: 'tomato.mine', color: '#654321' }],
  });
  const load = async () => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Load' }).click();
    await (await chooser).setFiles({
      name: 'rose.garden',
      mimeType: 'application/json',
      buffer: Buffer.from(text),
    });
  };
  const dialog = page.getByRole('dialog', { name: 'Keep your current collection?' });
  const before = await page.evaluate(() => JSON.stringify({ ...localStorage }));

  await load();
  await expect(dialog).toContainText('Mine');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.screenshot({ path: 'test-results/last-fix-load.png' });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).toBe(before);

  page.on('dialog', (asked) => asked.accept());
  await page.getByRole('button', { name: 'Reset to Default Garden' }).click();
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: 'test-results/last-fix-reset.png' });
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: 'test-results/last-fix-new.png' });
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).toBe(before);

  await load();
  await dialog.getByRole('button', { name: "Use the file's collection" }).click();
  await expect.poll(() => stored(GARDEN)).toContain('Rose bed');
  expect(JSON.parse((await stored('garden-planner-collection')) ?? '')).toHaveLength(1);
});

test('keeps the garden when the default one cannot be fetched', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('garden-planner-welcome-seen', '1'));
  const stored = () => page.evaluate((key) => localStorage.getItem(key), GARDEN);
  // The first visit is over once the default garden is in.
  await expect.poll(stored).toContain('"default-garden"');
  await page.reload();
  await expect(page.getByText('Garden Planner')).toBeVisible();
  const before = await stored();
  const said: string[] = [];
  page.on('dialog', (dialog) => {
    said.push(dialog.message());
    return dialog.accept();
  });
  await page.route('**/default.garden', (route) => route.abort());
  await page.getByRole('button', { name: 'Reset to Default Garden' }).click();
  await expect
    .poll(() => said[1])
    .toBe("Couldn't load the default garden. Your garden hasn't changed.");
  expect(await stored()).toBe(before);
});

test('gets the default garden on the next visit when the first is cut short', async ({ page }) => {
  const stored = () => page.evaluate((key) => localStorage.getItem(key), GARDEN);
  const open = () =>
    page.evaluate(() => {
      const { __gardenStore } = window as unknown as {
        __gardenStore?: { getState(): { garden: { id: string } } };
      };
      return __gardenStore?.getState().garden.id;
    });
  let release = () => {};
  const held = new Promise<void>((done) => {
    release = done;
  });
  await page.route('**/default.garden', async (route) => {
    await held;
    // The first page is gone by then, and its request with it.
    await route.continue().catch(() => {});
  });
  await page.goto('./');
  await expect(page.getByText('Garden Planner')).toBeVisible();
  await expect.poll(open).toBeTruthy();
  // Past anything that opening the canvas does to the garden.
  await page.waitForTimeout(1000);
  expect(await stored()).toBeNull();
  await page.reload();
  await expect(page.getByText('Garden Planner')).toBeVisible();
  expect(await stored()).toBeNull();
  release();
  await expect.poll(open).toBe('default-garden');
  await expect.poll(stored).toContain('"default-garden"');
});

test('says so when the garden cannot be written out', async ({ page }) => {
  await page.goto('./?fixture=garden-mixed');
  await expect(page.getByText('Garden Planner')).toBeVisible();
  await page.evaluate(() => {
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    (
      window as unknown as {
        __gardenStore: { getState(): { applyGardenPatch(u: object): void } };
      }
    ).__gardenStore
      .getState()
      .applyGardenPatch({ blueprint: loop });
  });
  await expect(page.getByRole('alert')).toContainText('Something went wrong in Garden Planner');
  await page.screenshot({ path: 'test-results/deferred-bfix-fault.png' });
});

test("two tabs keep to one garden, and lose neither one's work", async ({ page, context }) => {
  type Store = {
    getState(): { garden: { name: string; widthFt: number }; updateGarden(u: object): void };
  };
  const store = (tab: Page) => ({
    update: (u: object) =>
      tab.evaluate(
        (updates) =>
          (window as unknown as { __gardenStore: Store }).__gardenStore
            .getState()
            .updateGarden(updates),
        u,
      ),
    has: () =>
      tab.evaluate(() => {
        const { garden } = (window as unknown as { __gardenStore: Store }).__gardenStore.getState();
        return [garden.name, garden.widthFt];
      }),
  });
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('garden-planner-welcome-seen', '1'));
  await page.reload();
  await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), GARDEN)).toBeTruthy();
  const other = await context.newPage();
  await other.goto('./');
  await expect(other.getByText('Garden Planner')).toBeVisible();
  const [here, there] = [store(page), store(other)];

  await here.update({ name: 'Back yard' });
  await expect.poll(async () => (await there.has())[0]).toBe('Back yard');
  await there.update({ widthFt: 33 });
  await expect.poll(here.has).toEqual(['Back yard', 33]);

  // Neither answers the other's save with one of its own.
  const count = (tab: Page) =>
    tab.evaluate(
      () =>
        new Promise<number>((done) => {
          let heard = 0;
          window.addEventListener('storage', () => heard++);
          setTimeout(() => done(heard), 1000);
        }),
    );
  const heard = Promise.all([count(page), count(other)]);
  await here.update({ name: 'Front yard' });
  expect((await heard).every((n) => n <= 1)).toBe(true);
  await expect.poll(there.has).toEqual(['Front yard', 33]);
});
