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
  await page.getByRole('button', { name: 'Season plan' }).click();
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
  await page.getByRole('button', { name: 'Season plan' }).click();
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
